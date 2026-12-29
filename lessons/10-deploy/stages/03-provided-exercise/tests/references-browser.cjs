const { chromium } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  net = require('node:net'),
  assert = require('node:assert/strict'),
  { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'),
  results = [],
  delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function port() {
  const s = net.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const n = s.address().port;
  await new Promise((r) => s.close(r));
  return n;
}
async function login(p, user = 'Holmes') {
  await p.getByLabel('Username', { exact: true }).fill(user);
  await p.getByLabel('Password', { exact: true }).fill('community-demo-2026');
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
}
async function save(p) {
  await p.getByRole('button', { name: 'Save draft', exact: true }).click();
  await p.locator('.save-state').filter({ hasText: 'Saved on this device' }).waitFor();
}
async function state(p) {
  return p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const q = indexedDB.open('fieldnotes-kit-v1', 2);
        q.onerror = () => reject(q.error);
        q.onsuccess = () => {
          const db = q.result,
            tx = db.transaction(['records', 'record_summaries']),
            a = tx.objectStore('records').getAll(),
            b = tx.objectStore('record_summaries').getAll();
          tx.oncomplete = () => {
            db.close();
            resolve({
              owner: a.result.find((r) => r.id === 'device-owner'),
              refs: a.result.find((r) => r.kind === 'references'),
              drafts: a.result
                .filter((r) => r.kind === 'draft')
                .map((r) => ({
                  id: r.id,
                  form: r.form,
                  photoBytes: r.photos.map((p) => p.bytes.byteLength)
                })),
              summaries: b.result
            });
          };
          tx.onerror = () => reject(tx.error);
        };
      })
  );
}
(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'references-proof-')),
    n = await port(),
    origin = 'http://127.0.0.1:' + n,
    server = spawn(process.execPath, ['apps/node-api/src/server.mjs'], {
      cwd: root,
      env: {
        ...process.env,
        PORT: String(n),
        DATABASE_PATH: path.join(temp, 'fixture.sqlite3'),
        SEED_DEMO: '1',
        SERVE_WEB: '1'
      },
      stdio: 'inherit'
    });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(origin + '/api/health')).ok) {
          ready = true;
          break;
        }
      } catch {}
      await delay(100);
    }
    assert(ready);
    browser = await chromium.launch({
      channel: process.env.PWA_BROWSER || 'chrome',
      headless: true
    });
    fs.mkdirSync(path.join(root, '.local/reference-proof'), { recursive: true });
    for (const width of [390, 1440]) {
      const c = await browser.newContext({ viewport: { width, height: 900 } }),
        p = await c.newPage();
      let failure;
      try {
        await p.goto(origin);
        await p
          .getByText('Ready for offline reopening on this device.', { exact: true })
          .waitFor();
        await login(p);
        await p
          .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
          .waitFor();
        assert(await p.getByLabel('Location', { exact: true }).isDisabled());
        assert(await p.getByLabel('Room', { exact: true }).isDisabled());
        await p
          .getByLabel('Notes', { exact: true })
          .fill('Text and images can be drafted before downloading choices.');
        await p
          .getByLabel('Add photos', { exact: true })
          .setInputFiles(path.join(root, 'tests/fixtures/entrance-light.png'));
        await p.waitForFunction(
          () => document.querySelector('.photo img')?.naturalWidth > 0
        );
        await save(p);
        await p
          .getByRole('button', { name: 'Download reference lists', exact: true })
          .click();
        await p
          .locator('[data-reference-status]')
          .filter({ hasText: 'Reference lists committed on this device.' })
          .waitFor();
        assert.equal((await state(p)).refs.version, '1');
        await p.getByLabel('Location', { exact: true }).selectOption('hall');
        await p.getByLabel('Room', { exact: true }).selectOption('Kitchen');
        await p.getByLabel('Category', { exact: true }).selectOption('Lighting');
        await save(p);
        const first = await state(p);
        assert(!first.summaries.some((r) => r.kind === 'references'));
        assert(first.drafts[0].photoBytes[0] > 0);
        await c.setOffline(true);
        await p.reload();
        await p.getByLabel('Location', { exact: true }).waitFor();
        assert.equal(
          await p.getByLabel('Location', { exact: true }).inputValue(),
          'hall'
        );
        assert.equal(
          await p.getByLabel('Room', { exact: true }).inputValue(),
          'Kitchen'
        );
        assert.equal(
          await p.getByLabel('Category', { exact: true }).inputValue(),
          'Lighting'
        );
        assert(
          await p.evaluate(async () => {
            for (const name of await caches.keys())
              for (const request of await (await caches.open(name)).keys())
                if (new URL(request.url).pathname.startsWith('/api')) return false;
            return true;
          })
        );
        await p.getByLabel('Location', { exact: true }).selectOption('library');
        assert.equal(await p.getByLabel('Room', { exact: true }).inputValue(), '');
        assert.deepEqual(
          await p
            .getByLabel('Room', { exact: true })
            .locator('option')
            .allTextContents(),
          ['Choose a room', 'Reading room', 'Entrance']
        );
        await p.getByLabel('Room', { exact: true }).selectOption('Entrance');
        await save(p);
        await p.reload();
        assert.equal(
          await p.getByLabel('Room', { exact: true }).inputValue(),
          'Entrance'
        );
        await p
          .getByLabel('Notes', { exact: true })
          .fill('Keep this dirty edit through reference refresh failures.');
        await p
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await p
          .locator('[data-reference-status]')
          .filter({ hasText: 'Refresh failed' })
          .waitFor();
        assert.equal((await state(p)).refs.downloadId, first.refs.downloadId);
        assert.equal(
          await p.getByLabel('Notes', { exact: true }).inputValue(),
          'Keep this dirty edit through reference refresh failures.'
        );
        await c.setOffline(false);
        await p
          .getByRole('button', { name: 'Check server session', exact: true })
          .click();
        await p
          .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
          .waitFor();
        assert.match(
          await p.locator('[data-reference-status]').innerText(),
          /Refresh failed/
        );
        const invalid = {
          version: 'bad',
          locations: [
            { id: 'same', name: 'A', rooms: ['Room'] },
            { id: 'same', name: 'B', rooms: ['Room'] }
          ],
          categories: ['Other']
        };
        await p.route('**/api/lookups', (r) => r.fulfill({ json: invalid }));
        await p
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await p
          .getByText(
            'The server returned invalid reference lists. Previously saved choices remain on this device.',
            { exact: true }
          )
          .waitFor();
        assert.equal((await state(p)).refs.downloadId, first.refs.downloadId);
        await p.unroute('**/api/lookups');
        await p.evaluate(() => {
          window.realReferencePut = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (value, ...args) {
            if (value?.kind === 'references')
              throw new DOMException('Reference quota fixture', 'QuotaExceededError');
            return window.realReferencePut.call(this, value, ...args);
          };
        });
        await p
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await p
          .getByText(
            'Browser storage is full. Previously saved lists are unchanged. Preserve your drafts before freeing space, then retry.',
            { exact: true }
          )
          .waitFor();
        assert.equal((await state(p)).refs.downloadId, first.refs.downloadId);
        assert.equal(
          await p.getByLabel('Notes', { exact: true }).inputValue(),
          'Keep this dirty edit through reference refresh failures.'
        );
        await p.evaluate(() => {
          IDBObjectStore.prototype.put = window.realReferencePut;
        });
        await p
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await p
          .locator('[data-reference-status]')
          .filter({ hasText: 'Reference lists committed' })
          .waitFor();
        assert.notEqual((await state(p)).refs.downloadId, first.refs.downloadId);
        assert(
          !/quota|could not|invalid reference/i.test(
            await p.locator('form.panel > div[role=status]').innerText()
          )
        );
        assert.match(await p.locator('.save-state').innerText(), /Unsaved changes/);
        await p.getByLabel('Location', { exact: true }).selectOption('hall');
        await p.getByLabel('Room', { exact: true }).selectOption('Kitchen');
        await p.getByLabel('Category', { exact: true }).selectOption('Lighting');
        await save(p);
        const next = {
          version: '2',
          locations: [
            { id: 'library', name: 'Neighborhood library', rooms: ['Entrance'] }
          ],
          categories: ['Other']
        };
        await p.route('**/api/lookups', (r) => r.fulfill({ json: next }));
        await p
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await p
          .locator('[data-reference-version]')
          .filter({ hasText: 'Saved version 2' })
          .waitFor();
        await p.locator('[data-unavailable-choices]').waitFor();
        assert.equal(
          await p.getByLabel('Location', { exact: true }).inputValue(),
          'hall'
        );
        assert.equal(
          await p.getByLabel('Room', { exact: true }).inputValue(),
          'Kitchen'
        );
        assert.equal(
          await p.getByLabel('Category', { exact: true }).inputValue(),
          'Lighting'
        );
        assert.equal((await state(p)).drafts[0].form.room, 'Kitchen');
        await p.unroute('**/api/lookups');
        await p.evaluate(
          () =>
            new Promise((resolve, reject) => {
              const q = indexedDB.open('fieldnotes-kit-v1', 2);
              q.onsuccess = () => {
                const db = q.result,
                  tx = db.transaction('records', 'readwrite'),
                  store = tx.objectStore('records'),
                  r = store.getAll();
                r.onsuccess = () => {
                  const row = r.result.find((r) => r.kind === 'references');
                  store.put({ ...row, savedAt: Date.now() - 25 * 3600000 });
                };
                tx.oncomplete = () => {
                  db.close();
                  resolve();
                };
                tx.onerror = () => reject(tx.error);
              };
              q.onerror = () => reject(q.error);
            })
        );
        await c.setOffline(true);
        await p.reload();
        await p.locator('[data-unavailable-choices]').waitFor();
        assert.match(
          await p.locator('[data-reference-version]').innerText(),
          /More than 24 hours old/
        );
        assert.equal(
          await p.getByLabel('Location', { exact: true }).inputValue(),
          'hall'
        );
        await p.getByLabel('Location', { exact: true }).selectOption('library');
        assert.equal(await p.getByLabel('Room', { exact: true }).inputValue(), '');
        await p.getByLabel('Room', { exact: true }).selectOption('Entrance');
        await p.getByLabel('Category', { exact: true }).selectOption('Other');
        await save(p);
        await p.screenshot({
          path: path.join(root, `.local/reference-proof/references-${width}.png`),
          fullPage: true
        });
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
        );
        await c.setOffline(false);
        const other = await c.newPage();
        await other.goto(origin);
        await other
          .getByRole('button', { name: 'Sign out and lock', exact: true })
          .waitFor();
        let release, entered;
        const requested = new Promise((r) => (entered = r)),
          gate = new Promise((r) => (release = r));
        await p.route('**/api/lookups', async (route) => {
          entered();
          await gate;
          await route.fulfill({ json: { ...next, version: '3' } });
        });
        await p
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await requested;
        await other
          .getByRole('button', { name: 'Sign out and lock', exact: true })
          .click();
        await other.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
        release();
        await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
        const locked = await state(p);
        assert.equal(locked.refs.version, '2');
        assert.equal(locked.owner.locked, true);
        assert.equal(await p.getByLabel('Location', { exact: true }).count(), 0);
        await p.unroute('**/api/lookups');
        await login(p, 'Watson');
        await p
          .getByText(
            'This single-account workspace belongs to another account. Sign in to its original account; saved work cannot transfer.',
            { exact: true }
          )
          .waitFor();
        assert.equal((await state(p)).refs.version, '2');
        results.push({
          width,
          missingListsDoNotBlockTextPhotoDraft: true,
          explicitProtectedDownloadCommitted: true,
          offlineDependentChoicesPersist: true,
          parentChangeClearsRoom: true,
          apiResponsesNotInShell: true,
          failedRefreshKeepsCacheAndDirtyText: true,
          sessionCheckPreservesReferenceError: true,
          malformedResponseRejected: true,
          quotaFailureAtomicAndRetryRecovers: true,
          changedChoicesRetainedAndWarned: true,
          staleAgeVisible: true,
          referencePayloadOmittedFromSummaries: true,
          concurrentLogoutPreventsReferenceWrite: true,
          lockedOrOtherAccountDoesNotExposeChoices: true,
          noPageOverflow: true
        });
        await other.close();
      } catch (error) {
        failure = error;
        await p
          .screenshot({
            path: path.join(root, `.local/reference-proof/failure-${width}.png`),
            fullPage: true
          })
          .catch(() => {});
        throw error;
      } finally {
        await c.close();
      }
    }
    fs.writeFileSync(
      path.join(root, '.local/reference-proof/results.json'),
      JSON.stringify(
        {
          scope:
            'Actual isolated Chrome built PWA at phone/desktop widths; not physical-device/Safari or malicious-input certification',
          results
        },
        null,
        2
      ) + '\n'
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    if (browser) await browser.close();
    if (server.exitCode === null) {
      server.kill('SIGTERM');
      await new Promise((r) => server.once('exit', r));
    }
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
