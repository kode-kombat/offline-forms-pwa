const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  net = require('node:net'),
  { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'),
  delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function port() {
  const s = net.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const p = s.address().port;
  await new Promise((r) => s.close(r));
  return p;
}
async function login(p) {
  await p.getByLabel('Username', { exact: true }).fill('Holmes');
  await p.getByLabel('Password', { exact: true }).fill('community-demo-2026');
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
  await p
    .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
    .waitFor();
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fieldnotes-storage-')),
    n = await port(),
    origin = `http://127.0.0.1:${n}`,
    results = [];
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
  let browser;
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
    // A transient opening denial must not discard already committed work.
    const context = await browser.newContext(),
      p = await context.newPage();
    await p.goto(origin);
    await login(p);
    await p
      .getByLabel('Title', { exact: true })
      .fill('Retain through a transient storage denial');
    await p
      .getByLabel('Notes', { exact: true })
      .fill('Already committed notes survive a failed opening.');
    await p.getByRole('button', { name: 'Save draft', exact: true }).click();
    await p
      .locator('.save-state')
      .filter({ hasText: 'Saved on this device' })
      .waitFor();
    await p.addInitScript(() => {
      const actual = indexedDB.open.bind(indexedDB);
      let calls = 0;
      indexedDB.open = (...args) => {
        if (calls++ === 0)
          throw new DOMException('Transient opening denial fixture', 'SecurityError');
        return actual(...args);
      };
    });
    await p.reload();
    await p
      .getByRole('button', { name: 'Retry opening workspace', exact: true })
      .waitFor();
    await p
      .getByRole('button', { name: 'Retry opening workspace', exact: true })
      .click();
    await p.getByLabel('Notes', { exact: true }).waitFor();
    assert.equal(
      await p.getByLabel('Notes', { exact: true }).inputValue(),
      'Already committed notes survive a failed opening.'
    );
    results.push({
      transientSynchronousOpenDenialRetry: true,
      committedRecordPreservedWithoutReloadOrDeletion: true
    });
    await context.close();
    // An old version1 connection deliberately blocks the genuine schema2 upgrade.
    const blocked = await browser.newContext(),
      old = await blocked.newPage();
    await old.goto(origin + '/api/health');
    await old.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const q = indexedDB.open('fieldnotes-kit-v1', 1);
          q.onupgradeneeded = () =>
            q.result.createObjectStore('records', { keyPath: 'id' });
          q.onerror = () => reject(q.error);
          q.onsuccess = () => {
            window.heldOldDatabase = q.result;
            window.heldOldDatabase.onversionchange = () => {};
            const tx = q.result.transaction('records', 'readwrite'),
              store = tx.objectStore('records');
            store.put({
              id: 'device-owner',
              user: { id: '1', name: 'Holmes' },
              locked: false,
              logoutPending: false
            });
            store.put({
              id: 'upgrade-fixture',
              ownerId: '1',
              kind: 'draft',
              revision: 1,
              updated: Date.now(),
              form: { title: 'Before upgrade', notes: 'Original draft from schema1' },
              photos: []
            });
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(tx.error);
          };
        })
    );
    const next = await blocked.newPage();
    await next.goto(origin);
    await next
      .getByRole('button', { name: 'Retry opening workspace', exact: true })
      .waitFor();
    assert(
      (await next.locator('main').innerText()).includes('Close older Fieldnotes tabs')
    );
    await old.close();
    await next
      .getByRole('button', { name: 'Retry opening workspace', exact: true })
      .click();
    await next.getByLabel('Notes', { exact: true }).waitFor();
    assert.equal(
      await next.getByLabel('Notes', { exact: true }).inputValue(),
      'Original draft from schema1'
    );
    const migrated = await next.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const q = indexedDB.open('fieldnotes-kit-v1', 2);
          q.onerror = () => reject(q.error);
          q.onsuccess = () => {
            const db = q.result,
              r = db
                .transaction('record_summaries')
                .objectStore('record_summaries')
                .get('upgrade-fixture');
            r.onsuccess = () => {
              db.close();
              resolve(r.result);
            };
            r.onerror = () => reject(r.error);
          };
        })
    );
    assert.equal(migrated.form.title, 'Before upgrade');
    assert.equal(migrated.form.notes, '');
    results.push({
      blockedUpgradeShowsAction: true,
      closeOldTabAndRetryRecovers: true,
      schema1DraftPreserved: true,
      summaryOmitsNoteBody: true
    });
    await blocked.close();
    const denied = await browser.newContext();
    await denied.addInitScript(() => {
      indexedDB.open = () => {
        throw new DOMException('Persistent opening denial fixture', 'SecurityError');
      };
    });
    const d = await denied.newPage();
    await d.goto(origin);
    await d
      .getByRole('button', { name: 'Retry opening workspace', exact: true })
      .click();
    await d
      .getByRole('button', { name: 'Retry opening workspace', exact: true })
      .waitFor();
    assert.equal(await d.getByLabel('Notes', { exact: true }).count(), 0);
    assert(!(await d.locator('main').innerText()).includes('Saved on this device'));
    results.push({ permanentDenialRemainsHonest: true, noFalseCommittedSave: true });
    await denied.close();
    fs.mkdirSync(path.join(root, '.local/storage-proof'), { recursive: true });
    fs.writeFileSync(
      path.join(root, '.local/storage-proof/results.json'),
      JSON.stringify(
        {
          scope:
            'Actual isolated Chrome storage failure and migration fixtures; not physical-device or arbitrary storage-capacity certification',
          results
        },
        null,
        2
      )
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
