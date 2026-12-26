// Actual built UI + real IndexedDB contention. No mocked engine/storage responses.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const assert = require('node:assert/strict');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const root = process.cwd();
const storage = fs.readFileSync(path.join(root, 'packages/offline-core/storage.js'), 'utf8');
const dbName = storage.match(/indexedDB\.open\('([^']+)'/)[1];
const results = [];
const widths = (process.env.NAVIGATION_WIDTHS || '390,1440').split(',').map(Number);

async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

async function hold(page, ownerChange = null) {
  await page.evaluate(async ({ dbName, ownerChange }) => {
    const request = indexedDB.open(dbName, 2);
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    window.navigationHold = true;
    const tx = db.transaction('records', 'readwrite');
    const store = tx.objectStore('records');
    function loop() {
      const query = store.get('device-owner');
      query.onsuccess = () => {
        if (window.navigationHold) loop();
        else if (ownerChange) {
          const owner = query.result;
          store.put(ownerChange === 'lock'
            ? { ...owner, locked: true }
            : { ...owner, user: { ...owner.user, id: 'another-synthetic-owner' } });
        }
      };
    }
    loop();
    tx.oncomplete = () => db.close();
  }, { dbName, ownerChange });
}

async function savedDrafts(page) {
  return page.evaluate(async (dbName) => {
    const request = indexedDB.open(dbName, 2);
    const db = await new Promise((resolve) => request.onsuccess = () => resolve(request.result));
    const query = db.transaction('records').objectStore('records').getAll();
    const rows = await new Promise((resolve) => query.onsuccess = () => resolve(query.result));
    db.close();
    return rows.filter((row) => row.kind === 'draft').map((row) => row.form);
  }, dbName);
}

(async () => {
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const width of widths) {
      const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'fieldnotes-navigation-'));
      const port = await freePort();
      const origin = `http://127.0.0.1:${port}`;
      const server = spawn(process.execPath, ['apps/node-api/src/server.mjs'], {
        cwd: root,
        env: { ...process.env, PORT: String(port), DATABASE_PATH: path.join(temporary, 'fixture.sqlite'),
          SEED_DEMO: '1', SERVE_WEB: '1' },
        stdio: 'ignore'
      });
      try {
        let ready = false;
        for (let attempt = 0; attempt < 100; attempt++) {
          try { if ((await fetch(origin + '/api/health')).ok) { ready = true; break; } } catch {}
          await delay(100);
        }
        assert(ready, 'Synthetic API must listen');
        for (const scenario of ['editor-and-actions', 'locked-owner', 'changed-owner']) {
          const context = await browser.newContext({ viewport: { width, height: 900 } });
          const page = await context.newPage();
          try {
            await page.goto(origin);
            await page.getByText('Ready for offline reopening on this device.', { exact: true }).waitFor();
            await page.getByLabel('Username', { exact: true }).fill('Holmes');
            await page.getByLabel('Password', { exact: true }).fill('community-demo-2026');
            await page.getByRole('button', { name: 'Sign in', exact: true }).click();
            await page.getByLabel('Title', { exact: true }).waitFor();
            for (const title of ['Draft A', 'Draft B']) {
              await page.getByLabel('Title', { exact: true }).fill(title);
              await page.getByLabel('Notes', { exact: true }).fill(title + ' saved notes');
              await page.getByRole('button', { name: 'Save draft', exact: true }).click();
              await page.getByRole('button', { name: 'Open ' + title, exact: true }).waitFor();
              if (title === 'Draft A') await page.getByRole('button', { name: 'New draft', exact: true }).click();
            }
            // Observe actual controlled-value assignments without changing their behavior.
            await page.evaluate(() => {
              const element = document.querySelector('#draft-notes');
              const descriptor = Object.getOwnPropertyDescriptor(element, 'value') ||
                Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
              window.navigationValues = [element.value];
              Object.defineProperty(element, 'value', {
                configurable: true,
                get() { return descriptor.get.call(this); },
                set(value) { window.navigationValues.push(value); descriptor.set.call(this, value); }
              });
            });
            await hold(page, scenario === 'locked-owner' ? 'lock' : scenario === 'changed-owner' ? 'change' : null);
            await page.getByRole('button', { name: 'Open Draft A', exact: true }).click();
            const notes = page.getByLabel('Notes', { exact: true });
            assert(await notes.isDisabled(), 'Pending Open must disable Notes before the read resolves');
            assert(await page.getByLabel('Title', { exact: true }).isDisabled());
            for (const name of ['Save draft', 'New draft', 'Open Draft B', 'Queue immutable snapshot']) {
              const button = page.getByRole('button', { name, exact: true });
              if (await button.count()) {
                assert(await button.isDisabled(), name + ' must not overlap pending Open');
                // Even an attempted click on the disabled native control cannot change state.
                await button.evaluate((element) => element.click());
              }
            }
            assert.equal(await notes.inputValue(), 'Draft B saved notes');
            await page.evaluate(() => window.navigationHold = false);
            if (scenario === 'editor-and-actions') {
              await page.waitForFunction(() => {
                const element = document.querySelector('#draft-notes');
                return element && !element.disabled;
              });
              await page.waitForFunction(() => document.querySelector('#draft-notes')?.value === 'Draft A saved notes');
              await notes.fill('New text after Open completes');
              await page.getByRole('button', { name: 'Open Draft B', exact: true }).click();
              await page.getByText('Save current changes before opening another draft.', { exact: true }).waitFor();
              assert.equal(await notes.inputValue(), 'New text after Open completes', 'Dirty text survives refused navigation');
              await page.getByRole('button', { name: 'Save draft', exact: true }).click();
              await page.waitForFunction(() => document.querySelector('.save-state')?.textContent?.includes('Saved on this device'));
              const rows = await savedDrafts(page);
              assert(rows.some((form) => form.title === 'Draft A' && form.notes === 'New text after Open completes'));
              assert(rows.some((form) => form.title === 'Draft B' && form.notes === 'Draft B saved notes'));
            } else {
              await page.waitForFunction(() => {
                const element = document.querySelector('#draft-notes');
                if (element)
                  return !element.disabled && document.body.textContent.includes('Draft unavailable for this account.');
                // Reconciliation is allowed to close an account that became locked/unavailable.
                return [...document.querySelectorAll('button')].some(button => button.textContent === 'Sign in');
              });
              const observed = await page.evaluate(() => window.navigationValues);
              assert(!observed.includes('Draft A saved notes'), 'The rejected Open must never apply A, even before reconciliation hides the editor');
              const view = await page.evaluate(() => {
                const element = document.querySelector('#draft-notes');
                return {
                  notes: element ? element.value : null,
                  login: [...document.querySelectorAll('button')].some(button => button.textContent === 'Sign in')
                };
              });
              if (view.notes !== null)
                assert.equal(view.notes, 'Draft B saved notes', 'Existing B remains if the account is still displayed');
              else
                assert(view.login, 'A reconciled locked account must require login');
              const rows = await savedDrafts(page);
              assert(rows.some(form => form.title === 'Draft A' && form.notes === 'Draft A saved notes'));
              assert(rows.some(form => form.title === 'Draft B' && form.notes === 'Draft B saved notes'));
            }
            const result = { width, scenario, pendingEditorDisabled: true, assertionsPassed: true };
            results.push(result);
            console.log(JSON.stringify(result));
          } finally { await context.close(); }
        }
      } finally {
        if (server.exitCode === null) {
          server.kill('SIGTERM');
          await Promise.race([new Promise((resolve) => server.once('exit', resolve)), delay(5000)]);
          if (server.exitCode === null) server.kill('SIGKILL');
        }
        fs.rmSync(temporary, { recursive: true, force: true });
      }
    }
    const target = process.env.NAVIGATION_PROOF || '.local/navigation-proof/results.json';
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify({ dbName, results, passed: true }, null, 2) + '\n');
    console.log('PASS: pending Open protects editor text, serializes controls, and rejects changed or locked owners.');
  } finally { await browser?.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
