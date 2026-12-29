const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const root = path.resolve(__dirname, '..'),
  results = [],
  delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function state(p) {
  return p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const q = indexedDB.open('fieldnotes-kit-v1', 2);
        q.onerror = () => reject(q.error);
        q.onsuccess = () => {
          const db = q.result,
            tx = db.transaction('records'),
            r = tx.objectStore('records').getAll();
          tx.oncomplete = () => {
            db.close();
            resolve(
              r.result.map((x) => ({
                ...x,
                photos: x.photos?.map((p) => ({
                  id: p.id,
                  name: p.name,
                  size: p.bytes.byteLength
                }))
              }))
            );
          };
          tx.onerror = () => reject(tx.error);
        };
      })
  );
}
async function status(row, value, attempts) {
  for (let i = 0; i < 400; i++) {
    const s = await row.locator('[data-delivery-status]').innerText();
    if (
      s.startsWith(value + ' ·') &&
      (attempts == null || s.includes('· ' + attempts + ' attempts'))
    )
      return;
    await delay(50);
  }
  throw Error('Missing ' + value + ': ' + (await row.innerText()));
}
async function login(p) {
  await p.getByLabel('Username', { exact: true }).fill('Holmes');
  await p.getByLabel('Password', { exact: true }).fill('community-demo-2026');
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
  await p
    .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
    .waitFor();
  await p.getByLabel('Title', { exact: true }).waitFor();
}
async function pause(p, value) {
  const c = p.getByLabel('Automatic sync while this app is open', { exact: true });
  if ((await c.isChecked()) !== !value) {
    await c.setChecked(!value);
    await p
      .locator('[data-sync-preference]')
      .filter({ hasText: 'saved on this device' })
      .waitFor();
  }
}
async function newDraft(p) {
  await p.getByRole('button', { name: 'New draft', exact: true }).click();
  for (let i = 0; i < 100; i++) {
    if ((await p.getByLabel('Title', { exact: true }).inputValue()) === '') return;
    await delay(20);
  }
  throw Error('New draft did not open');
}
async function queue(p, title, photo = false) {
  await p.getByLabel('Title', { exact: true }).fill(title);
  await p
    .getByLabel('Notes', { exact: true })
    .fill('Original frozen notes for ' + title);
  await p.getByLabel('Location', { exact: true }).selectOption('hall');
  await p.getByLabel('Room', { exact: true }).selectOption('Kitchen');
  await p.getByLabel('Category', { exact: true }).selectOption('Lighting');
  if (photo) {
    await p
      .getByLabel('Add photos', { exact: true })
      .setInputFiles(path.join(root, 'tests/fixtures/entrance-light.png'));
    await p.locator('.photo img').waitFor();
  }
  await p
    .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
    .click();
  const row = p.locator('[data-outbox-id]').filter({ hasText: title });
  await row.waitFor();
  return { row, id: await row.getAttribute('data-outbox-id') };
}
async function save(p) {
  await p.getByRole('button', { name: 'Save draft', exact: true }).click();
  await p.locator('.save-state').filter({ hasText: 'Saved on this device' }).waitFor();
}
(async () => {
  const { createApp } = await import('../apps/node-api/src/app.mjs');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'session-recovery-'));
  let app,
    server,
    origin,
    browser,
    fixtureNumber = 0;
  const expire = () =>
    app.locals.db.exec("UPDATE sessions SET data=json_set(data,'$.accessUntil',0)");
  const revoke = () => app.locals.db.exec('DELETE FROM sessions');
  const count = (id) =>
    app.locals.db
      .prepare('SELECT COUNT(*) AS n FROM reports WHERE operation_id=?')
      .get(id).n;
  const assertOriginalPhoto = () =>
    assert.deepEqual(
      Buffer.from(
        app.locals.db
          .prepare('SELECT bytes FROM attachments ORDER BY rowid DESC LIMIT 1')
          .get().bytes
      ),
      fs.readFileSync(path.join(root, 'tests/fixtures/entrance-light.png'))
    );
  async function setup(width) {
    if (server) {
      await new Promise((r) => server.close(r));
      app.locals.close();
    }
    app = createApp({
      demo: true,
      database: path.join(temp, 'fixture-' + ++fixtureNumber + '.sqlite3'),
      staticRoot: path.join(root, 'apps/react-web/dist')
    });
    server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    origin = 'http://127.0.0.1:' + server.address().port;
    const c = await browser.newContext({ viewport: { width, height: 900 } }),
      p = await c.newPage();
    p.setDefaultTimeout(15000);
    await p.goto(origin);
    await login(p);
    await p
      .getByText('Ready for offline reopening on this device.', { exact: true })
      .waitFor();
    await p
      .getByRole('button', { name: 'Download reference lists', exact: true })
      .click();
    await p
      .locator('[data-reference-status]')
      .filter({ hasText: 'Reference lists committed' })
      .waitFor();
    return { c, p };
  }
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    fs.mkdirSync(path.join(root, '.local/session-proof'), { recursive: true });
    for (const width of [390, 1440]) {
      {
        const { c, p } = await setup(width);
        let renews = 0;
        p.on('request', (r) => {
          if (r.url().endsWith('/api/renew')) renews++;
        });
        expire();
        const x = await queue(p, 'Expired short access original', true);
        await status(x.row, 'sent');
        assert.equal(count(x.id), 1);
        assert.equal(renews, 1);
        assertOriginalPhoto();
        assert.match(
          await p.locator('[data-session-recovery]').innerText(),
          /Server access renewed/
        );
        results.push({
          width,
          expiredServerAccessAutomaticallyRenewsSameAccountAndOriginalPhotoOperation: true
        });
        await c.close();
      }
      {
        const { c, p } = await setup(width);
        await pause(p, true);
        const x = await queue(p, 'Concurrent renewal original', true);
        expire();
        let requests = 0,
          release;
        await p.route('**/api/renew', async (route) => {
          requests++;
          await new Promise((r) => (release = r));
          await route.continue();
        });
        await x.row
          .getByRole('button', {
            name: 'Send Concurrent renewal original',
            exact: true
          })
          .click();
        for (let i = 0; i < 200 && !release; i++) await delay(20);
        assert(release);
        await p
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await delay(300);
        assert.equal(requests, 1);
        release();
        await status(x.row, 'sent');
        await p
          .locator('[data-reference-status]')
          .filter({ hasText: 'Reference lists committed' })
          .waitFor();
        assert.equal(requests, 1);
        assert.equal(count(x.id), 1);
        assertOriginalPhoto();
        results.push({
          width,
          concurrentProtectedReadAndSendShareOneInProcessRenewal: true
        });
        await c.close();
      }
      {
        const { c, p } = await setup(width);
        revoke();
        const x = await queue(p, 'Revoked session saved original', true);
        await status(x.row, 'auth');
        const saved = (await state(p)).find((r) => r.id === x.id);
        await p
          .getByLabel('Title', { exact: true })
          .fill('Separate dirty relogin draft');
        await p
          .getByLabel('Notes', { exact: true })
          .fill('Keep my different notes while I sign in again.');
        await p.getByLabel('Username', { exact: true }).fill('Holmes');
        await p.getByLabel('Password', { exact: true }).fill('wrong-password');
        await p.getByRole('button', { name: 'Sign in', exact: true }).click();
        await p
          .getByText('Check your username and password.', { exact: true })
          .waitFor();
        let current = (await state(p)).find((r) => r.id === x.id);
        assert.equal(current.status, 'auth');
        assert.equal(current.operationId, saved.operationId);
        assert.deepEqual(current.photos, saved.photos);
        assert.equal(count(x.id), 0);
        assert.equal(
          await p.getByLabel('Notes', { exact: true }).inputValue(),
          'Keep my different notes while I sign in again.'
        );
        await login(p);
        await status(x.row, 'sent');
        assert.equal(count(x.id), 1);
        assertOriginalPhoto();
        assert.equal(
          await p.getByLabel('Notes', { exact: true }).inputValue(),
          'Keep my different notes while I sign in again.'
        );
        results.push({
          width,
          wrongLoginRetainsOriginalQueueAndSuccessfulOriginalLoginAutomaticallyResumesWithoutSend: true,
          separateDraftNotesRetained: true
        });
        await c.close();
      }
      {
        const { c, p } = await setup(width);
        await pause(p, true);
        const x = await queue(p, 'Paused expired session original');
        revoke();
        await x.row
          .getByRole('button', {
            name: 'Send Paused expired session original',
            exact: true
          })
          .click();
        await status(x.row, 'auth');
        await login(p);
        await delay(1300);
        await status(x.row, 'queued', 1);
        assert.equal(count(x.id), 0);
        assert.equal(
          await p
            .getByLabel('Automatic sync while this app is open', { exact: true })
            .isChecked(),
          false
        );
        await p.getByRole('button', { name: 'Sync all unsynced', exact: true }).click();
        await status(x.row, 'sent');
        assert.equal(count(x.id), 1);
        results.push({
          width,
          originalReloginRequeuesAuthRowButHonorsPersistedPauseUntilManualAll: true
        });
        await c.close();
      }
      {
        const { c, p } = await setup(width);
        await pause(p, true);
        const x = await queue(p, 'Wrong cookie owner original', true);
        revoke();
        await x.row
          .getByRole('button', {
            name: 'Send Wrong cookie owner original',
            exact: true
          })
          .click();
        await status(x.row, 'auth');
        await p.evaluate(async () => {
          const data = await (await fetch('/api/session')).json();
          const r = await fetch('/api/login', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': data.csrfToken
            },
            body: JSON.stringify({
              username: 'Watson',
              password: 'community-demo-2026'
            })
          });
          if (!r.ok) throw Error('Different-account fixture sign-in failed');
        });
        expire();
        await p
          .getByRole('button', { name: 'Check server session', exact: true })
          .click();
        await p
          .locator('[data-session-recovery]')
          .filter({ hasText: 'The server account changed.' })
          .waitFor();
        assert.equal(count(x.id), 0);
        let row = (await state(p)).find((r) => r.id === x.id);
        assert.equal(row.status, 'auth');
        assert.equal(row.ownerId, '1');
        await login(p);
        await status(x.row, 'queued');
        await x.row
          .getByRole('button', {
            name: 'Send Wrong cookie owner original',
            exact: true
          })
          .click();
        await status(x.row, 'sent');
        assertOriginalPhoto();
        results.push({
          width,
          renewedDifferentCookieIdentityCannotAdoptOrUploadOriginalAccountWork: true
        });
        await c.close();
      }
      {
        const { c, p } = await setup(width);
        expire();
        let renews = 0;
        await p.route('**/api/renew', async (route) => {
          renews++;
          await route.fulfill({
            status: 503,
            headers: { 'Retry-After': '8' },
            contentType: 'application/json',
            body: JSON.stringify({
              error: {
                code: 'temporary',
                message: 'Actual isolated renewal service unavailable.'
              }
            })
          });
        });
        const x = await queue(p, 'Renewal service wait original', true);
        await status(x.row, 'queued', 1);
        const row = (await state(p)).find((r) => r.id === x.id);
        assert.equal(row.error.status, 503);
        assert(row.retryNotBefore > Date.now() + 6000);
        await delay(1200);
        assert.equal(renews, 1);
        assert.equal(count(x.id), 0);
        await p.unroute('**/api/renew');
        await status(x.row, 'sent');
        assert.equal(count(x.id), 1);
        assertOriginalPhoto();
        results.push({
          width,
          renewal503WaitPersistsAndAutomaticRecoveryKeepsOriginalSnapshot: true
        });
        await c.close();
      }
      {
        const { c, p } = await setup(width);
        revoke();
        const x = await queue(p, 'Login quota original', true);
        await status(x.row, 'auth');
        await p
          .getByLabel('Notes', { exact: true })
          .fill('Keep this unsaved note when saving before login fails.');
        let loginPosts = 0;
        p.on('request', (r) => {
          if (r.url().endsWith('/api/login')) loginPosts++;
        });
        await p.evaluate(() => {
          const original = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (v, ...args) {
            if (this.name === 'records' && v?.kind === 'draft')
              throw new DOMException(
                'Actual isolated draft quota',
                'QuotaExceededError'
              );
            return original.call(this, v, ...args);
          };
        });
        await p.getByLabel('Username', { exact: true }).fill('Holmes');
        await p.getByLabel('Password', { exact: true }).fill('community-demo-2026');
        await p.getByRole('button', { name: 'Sign in', exact: true }).click();
        await p.locator('.save-state').filter({ hasText: 'Save failed' }).waitFor();
        assert.equal(loginPosts, 0);
        assert.equal(count(x.id), 0);
        assert.equal((await state(p)).find((r) => r.id === x.id).status, 'auth');
        assert.equal(
          await p.getByLabel('Notes', { exact: true }).inputValue(),
          'Keep this unsaved note when saving before login fails.'
        );
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
        );
        await p.screenshot({
          path: path.join(root, `.local/session-proof/recovery-${width}.png`)
        });
        results.push({
          width,
          failedDirtySavePreventsLoginWithoutDiscardingDraftOrOriginalQueue: true,
          noHorizontalOverflow: true
        });
        await c.close();
      }
    }
    fs.writeFileSync(
      path.join(root, '.local/session-proof/results.json'),
      JSON.stringify(
        {
          scope:
            'Actual built React/Node Chrome390/1440, server-side expiry/deletion and explicit isolated renewal/dirty-storage fixtures. No physical-device/public-host certification.',
          results
        },
        null,
        2
      ) + '\n'
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser?.close();
    await new Promise((r) => server.close(r));
    app.locals.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
