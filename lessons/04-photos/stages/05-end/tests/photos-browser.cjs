const { chromium } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  net = require('node:net'),
  assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'),
  delay = (ms) => new Promise((r) => setTimeout(r, ms)),
  png = fs.readFileSync(path.join(__dirname, 'fixtures/entrance-light.png')),
  digest = crypto.createHash('sha256').update(png).digest('hex');
async function port() {
  const s = net.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const n = s.address().port;
  await new Promise((r) => s.close(r));
  return n;
}
async function rows(p) {
  return p.evaluate(async () => {
    const records = await new Promise((resolve, reject) => {
      const q = indexedDB.open('fieldnotes-kit-v1', 2);
      q.onerror = () => reject(q.error);
      q.onsuccess = () => {
        const db = q.result,
          r = db.transaction('records').objectStore('records').getAll();
        r.onsuccess = () => {
          db.close();
          resolve(r.result.filter((row) => row.kind === 'draft'));
        };
        r.onerror = () => reject(r.error);
      };
    });
    return Promise.all(
      records.map(async (row) => ({
        id: row.id,
        ownerId: row.ownerId,
        notes: row.form.notes,
        photos: await Promise.all(
          row.photos.map(async (photo) => ({
            name: photo.name,
            arrayBuffer: photo.bytes instanceof ArrayBuffer,
            bytes: photo.bytes.byteLength,
            sha256: [
              ...new Uint8Array(await crypto.subtle.digest('SHA-256', photo.bytes))
            ]
              .map((x) => x.toString(16).padStart(2, '0'))
              .join('')
          }))
        )
      }))
    );
  });
}
async function saved(p) {
  await p.locator('.save-state').filter({ hasText: 'Saved on this device' }).waitFor();
}
async function idle(p) {
  await p.waitForFunction(() => !document.querySelector('fieldset')?.disabled);
}
async function pick(
  p,
  name = 'entrance-light.png',
  buffer = png,
  mimeType = 'image/png'
) {
  await p.locator('input[name=photos]').setInputFiles({ name, mimeType, buffer });
  await idle(p);
}
async function rendered(p, count) {
  try {
    await p.waitForFunction((count) => {
      const images = [...document.querySelectorAll('.photo-list img')];
      return (
        images.length === count &&
        images.every((im) => im.complete && im.naturalWidth === 320)
      );
    }, count);
  } catch (error) {
    console.log(
      'PHOTO DIAGNOSTIC',
      await p.locator('main').innerText(),
      await p
        .locator('.photo-list img')
        .evaluateAll((xs) =>
          xs.map((x) => ({ src: x.src, width: x.naturalWidth, complete: x.complete }))
        )
    );
    await p.screenshot({
      path: path.join(root, '.local/photo-proof/diagnostic.png'),
      fullPage: true
    });
    throw error;
  }
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-proof-')),
    n = await port(),
    origin = `http://127.0.0.1:${n}`,
    results = [];
  let browser;
  const server = spawn(process.execPath, ['apps/node-api/src/server.mjs'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(n),
      DATABASE_PATH: path.join(tmp, 'fixture.sqlite3'),
      SEED_DEMO: '1',
      SERVE_WEB: '1'
    },
    stdio: 'ignore'
  });
  try {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(origin + '/api/health')).ok) break;
      } catch {}
      await delay(100);
    }
    browser = await chromium.launch({
      channel: process.env.PWA_BROWSER || 'chrome',
      headless: true
    });
    fs.mkdirSync(path.join(root, '.local/photo-proof'), { recursive: true });
    for (const width of [390, 1440]) {
      const c = await browser.newContext({ viewport: { width, height: 900 } });
      await c.addInitScript(() => {
        window.revokedPhotoURLs = [];
        const actual = URL.revokeObjectURL.bind(URL);
        URL.revokeObjectURL = (url) => {
          window.revokedPhotoURLs.push(url);
          actual(url);
        };
      });
      const p = await c.newPage();
      p.on('dialog', (dialog) => dialog.accept());
      await p.goto(origin);
      await p
        .getByText('Ready for offline reopening on this device.', { exact: true })
        .waitFor();
      await p.getByLabel('Username', { exact: true }).fill('Holmes');
      await p.getByLabel('Password', { exact: true }).fill('community-demo-2026');
      await p.getByRole('button', { name: 'Sign in', exact: true }).click();
      await p.getByLabel('Notes', { exact: true }).waitFor();
      await p.getByLabel('Title', { exact: true }).fill('Entrance light ' + width);
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Synthetic inspection with a local photo.');
      const scriptBlocked = await p.evaluate(
        () =>
          new Promise((resolve) => {
            const url = URL.createObjectURL(
                new Blob(['window.fixtureDisallowedBlobScript = true;'], {
                  type: 'application/javascript'
                })
              ),
              script = document.createElement('script');
            script.src = url;
            const finish = () => {
              script.remove();
              URL.revokeObjectURL(url);
              resolve(window.fixtureDisallowedBlobScript !== true);
            };
            script.onload = finish;
            script.onerror = finish;
            document.head.append(script);
          })
      );
      assert(scriptBlocked, 'Image Blob permission must not enable Blob scripts');
      await pick(p);
      await rendered(p, 1);
      assert.equal((await rows(p)).length, 0);
      assert((await p.locator('.save-state').innerText()).includes('Unsaved changes'));
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      await p.waitForFunction(() => !document.querySelector('main').innerText.includes('Photos added to this draft. Save draft'));
      let data = await rows(p);
      assert.equal(data[0].photos[0].sha256, digest);
      assert(data[0].photos[0].arrayBuffer);
      await c.setOffline(true);
      await p.reload();
      await rendered(p, 1);
      assert.equal((await rows(p))[0].photos[0].sha256, digest);
      await pick(p, 'switch-check.png');
      await rendered(p, 2);
      await p.evaluate(() => {
        window.originalPhotoPut = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (value, ...args) {
          if (value?.kind === 'draft')
            throw new DOMException('photo quota fixture', 'QuotaExceededError');
          return window.originalPhotoPut.call(this, value, ...args);
        };
      });
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await p.locator('.save-state').filter({ hasText: 'Save failed' }).waitFor();
      assert.equal((await rows(p))[0].photos.length, 1);
      assert.equal(await p.locator('.photo-list img').count(), 2);
      await p.evaluate(() => {
        IDBObjectStore.prototype.put = window.originalPhotoPut;
      });
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      await p.reload();
      await rendered(p, 2);
      assert((await rows(p))[0].photos.every((x) => x.sha256 === digest));
      const removedURL = await p
        .getByRole('img', { name: 'switch-check.png', exact: true })
        .getAttribute('src');
      await p
        .getByRole('button', { name: 'Remove switch-check.png', exact: true })
        .click();
      await rendered(p, 1);
      await p.waitForFunction(
        (url) => window.revokedPhotoURLs.includes(url),
        removedURL
      );
      assert.equal((await rows(p))[0].photos.length, 2);
      await p.reload();
      await rendered(p, 2);
      await p
        .getByRole('button', { name: 'Remove switch-check.png', exact: true })
        .click();
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      await p.waitForFunction(() => !document.querySelector('main').innerText.includes('Photo removed from the editor. Save draft'));
      await p.reload();
      await rendered(p, 1);
      assert.equal((await rows(p))[0].photos.length, 1);
      await c.setOffline(false);
      await p
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .waitFor();
      await p.waitForFunction(
        () =>
          !document
            .querySelector('main')
            .innerText.includes('Could not reach the server.')
      );
      await p.screenshot({
        path: path.join(root, `.local/photo-proof/photos-${width}.png`),
        fullPage: true
      });
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
      );
      const before = await p.locator('.photo-list img').count();
      for (const fixture of [
        {
          name: 'renamed.jpg',
          mimeType: 'image/jpeg',
          buffer: png,
          message: 'does not match'
        },
        {
          name: 'not-a-photo.png',
          mimeType: 'image/png',
          buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
          message: 'Choose a valid JPEG'
        },
        {
          name: 'corrupt.png',
          mimeType: 'image/png',
          buffer: Buffer.concat([png.subarray(0, 8), Buffer.alloc(100)]),
          message: 'cannot be decoded'
        },
        {
          name: 'empty.png',
          mimeType: 'image/png',
          buffer: Buffer.alloc(0),
          message: 'nonempty'
        },
        {
          name: 'too-large.png',
          mimeType: 'image/png',
          buffer: Buffer.alloc(2 * 1048576 + 1),
          message: 'at most 2 MiB'
        },
        {
          name: 'too-many-pixels.png',
          mimeType: 'image/png',
          buffer: fs.readFileSync(path.join(__dirname, 'fixtures/over-12mp.png')),
          message: '12 megapixels'
        }
      ]) {
        await pick(p, fixture.name, fixture.buffer, fixture.mimeType);
        await p.getByRole('status').filter({ hasText: fixture.message }).waitFor();
        assert.equal(await p.locator('.photo-list img').count(), before);
      }
      await p.locator('input[name=photos]').setInputFiles([
        { name: 'valid-extra.png', mimeType: 'image/png', buffer: png },
        { name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') }
      ]);
      await p.getByText('Choose a valid JPEG', { exact: false }).waitFor();
      await idle(p);
      assert.equal(await p.locator('.photo-list img').count(), before);
      await p.locator('input[name=photos]').setInputFiles(
        Array.from({ length: 4 }, (_, i) => ({
          name: `extra-${i}.png`,
          mimeType: 'image/png',
          buffer: png
        }))
      );
      await p.getByText('Attach at most four photos.', { exact: false }).waitFor();
      await idle(p);
      assert.equal(await p.locator('.photo-list img').count(), before);
      // A real second app tab must preserve both a stale photo edit and the accepted original.
      const second = await c.newPage();
      await second.goto(origin);
      await rendered(second, 1);
      await pick(second, 'second-tab.png');
      await rendered(second, 2);
      await p
        .getByLabel('Notes', { exact: true })
        .fill('First tab saves a newer revision.');
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      await second.getByRole('button', { name: 'Save draft', exact: true }).click();
      await second.locator('.save-state').filter({ hasText: 'Save failed' }).waitFor();
      await second
        .getByRole('button', { name: 'Save separate copy', exact: true })
        .click();
      await saved(second);
      data = await rows(second);
      assert.equal(data.length, 2);
      assert.deepEqual(data.map((x) => x.photos.length).sort(), [1, 2]);
      assert(data.every((x) => x.photos.every((photo) => photo.sha256 === digest)));
      await second.close();
      const summaries = await p.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const q = indexedDB.open('fieldnotes-kit-v1', 2);
            q.onerror = () => reject(q.error);
            q.onsuccess = () => {
              const db = q.result,
                r = db
                  .transaction('record_summaries')
                  .objectStore('record_summaries')
                  .getAll();
              r.onsuccess = () => {
                db.close();
                resolve(r.result.filter((x) => x.kind === 'draft'));
              };
            };
          })
      );
      assert(
        summaries.every((x) =>
          x.photos.every(
            (photo) => photo.bytes === undefined && photo.size === png.length
          )
        )
      );
      await p.getByRole('button', { name: 'New draft', exact: true }).click();
      await p.locator('input[name=photos]').setInputFiles(
        Array.from({ length: 4 }, (_, i) => ({
          name: `total-${i}.png`,
          mimeType: 'image/png',
          buffer: Buffer.alloc(2 * 1048576)
        }))
      );
      await p
        .getByRole('status')
        .filter({ hasText: 'Keep all attached photos within 6 MiB total.' })
        .waitFor();
      await idle(p);
      assert.equal(await p.locator('.photo-list img').count(), 0);
      await p.getByRole('button', { name: 'Sign out and lock', exact: true }).click();
      await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
      assert.equal(await p.locator('.photo-list img').count(), 0);
      results.push({
        width,
        selectedPreviewNotClaimedCommitted: true,
        actualImageDecoded: true,
        committedArrayBufferHashMatches: true,
        offlinePhotoReload: true,
        quotaFailurePreservesPreviewAndOldBytes: true,
        removalRequiresCommit: true,
        committedPhotoChangesClearOnlyTheirOwnPrompts: true,
        objectURLRevoked: true,
        blobScriptStillBlocked: true,
        typeMismatchCorruptUnsupportedEmptyOversizeAndPixelLimitRejected: true,
        invalidBatchDoesNotPartiallyAttach: true,
        countAndTotalSizeLimits: true,
        staleTabSeparateCopyPreservesBothPhotoSets: true,
        summariesOmitBinaryPayload: true,
        logoutHidesPreviews: true,
        noPageOverflow: true
      });
      await c.close();
    }
    fs.writeFileSync(
      path.join(root, '.local/photo-proof/results.json'),
      JSON.stringify(
        {
          fixtureSHA256: digest,
          scope:
            'Actual isolated built Chrome390/1440 image decode/bytes/storage/error checks; no upload or physical-device certification',
          results
        },
        null,
        2
      ) + '\n'
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
    if (server.exitCode === null) await new Promise((r) => server.once('exit', r));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
