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
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'reference-recovery-')),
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
    fs.mkdirSync(path.join(root, '.local/reference-recovery-proof'), {
      recursive: true
    });
    for (const width of [390, 1440]) {
      const c = await browser.newContext({ viewport: { width, height: 900 } }),
        p = await c.newPage();
      try {
        await p.goto(origin);
        await p
          .getByText('Ready for offline reopening on this device.', { exact: true })
          .waitFor();
        await login(p);
        await p
          .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
          .waitFor();
        await p
          .getByRole('button', { name: 'Download reference lists', exact: true })
          .click();
        await p
          .locator('[data-reference-status]')
          .filter({ hasText: 'Reference lists committed' })
          .waitFor();
        assert(
          !/Device time is earlier/.test(
            await p.locator('[data-reference-version]').innerText()
          )
        );
        await p.getByLabel('Location', { exact: true }).selectOption('hall');
        await p.getByLabel('Room', { exact: true }).selectOption('Kitchen');
        await p.getByLabel('Category', { exact: true }).selectOption('Lighting');
        await p
          .getByLabel('Notes', { exact: true })
          .fill('Saved choices and photo survive a missing reference cache.');
        await p
          .getByLabel('Add photos', { exact: true })
          .setInputFiles(path.join(root, 'tests/fixtures/entrance-light.png'));
        await p.waitForFunction(
          () => document.querySelector('.photo img')?.naturalWidth > 0
        );
        await save(p);
        const before = await state(p);
        await p.evaluate(
          () =>
            new Promise((resolve, reject) => {
              const q = indexedDB.open('fieldnotes-kit-v1', 2);
              q.onerror = () => reject(q.error);
              q.onsuccess = () => {
                const db = q.result,
                  tx = db.transaction('records', 'readwrite'),
                  store = tx.objectStore('records'),
                  r = store.getAll();
                r.onsuccess = () => {
                  const row = r.result.find((r) => r.kind === 'references');
                  if (!row) {
                    reject(Error('Missing cache fixture'));
                    return;
                  }
                  store.delete(row.id);
                };
                tx.oncomplete = () => {
                  db.close();
                  resolve();
                };
                tx.onerror = () => reject(tx.error);
              };
            })
        );
        await c.setOffline(true);
        await p.reload();
        await p
          .locator('[data-unavailable-choices]')
          .filter({ hasText: 'Reference lists are unavailable' })
          .waitFor();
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
        assert(await p.getByLabel('Location', { exact: true }).isDisabled());
        assert.match(
          await p
            .getByLabel('Location', { exact: true })
            .locator('option:checked')
            .innerText(),
          /Saved location/
        );
        assert.equal(
          (await state(p)).drafts[0].photoBytes[0],
          before.drafts[0].photoBytes[0]
        );
        assert.deepEqual(
          await p.locator('[data-retained-choices] dd').allTextContents(),
          ['hall', 'Kitchen', 'Lighting']
        );
        assert(
          await p
            .locator('[data-retained-choices] dd')
            .evaluateAll((nodes) =>
              nodes.every((node) => node.scrollWidth <= node.clientWidth + 1)
            )
        );
        await p
          .locator('[data-retained-choices]')
          .screenshot({
            path: path.join(
              root,
              `.local/reference-recovery-proof/retained-values-${width}.png`
            )
          });
        await p
          .getByText('Sign in to verify the server session', { exact: true })
          .waitFor();
        assert.equal(
          await p.getByText('Sign in to unlock saved work', { exact: true }).count(),
          0
        );
        await p
          .getByLabel('Notes', { exact: true })
          .fill('Keep this dirty text while restoring missing lists.');
        await c.setOffline(false);
        await p
          .getByRole('button', { name: 'Check server session', exact: true })
          .click();
        await p
          .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
          .waitFor();
        await p
          .getByRole('button', { name: 'Download reference lists', exact: true })
          .click();
        await p
          .locator('[data-reference-status]')
          .filter({ hasText: 'Reference lists committed' })
          .waitFor();
        assert.equal(await p.locator('[data-unavailable-choices]').count(), 0);
        assert.equal(
          await p.getByLabel('Notes', { exact: true }).inputValue(),
          'Keep this dirty text while restoring missing lists.'
        );
        assert(
          !/Device time is earlier/.test(
            await p.locator('[data-reference-version]').innerText()
          )
        );
        await save(p);
        const cached = await state(p);
        await p
          .getByLabel('Notes', { exact: true })
          .fill('Keep this edit through a real unauthorized response.');
        await c.clearCookies();
        await p
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await p
          .getByRole('heading', { name: 'Saved local workspace: Holmes', exact: true })
          .waitFor();
        await p
          .getByText('Sign in to verify the server session', { exact: true })
          .waitFor();
        await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
        assert.equal((await state(p)).refs.downloadId, cached.refs.downloadId);
        assert.equal(
          await p.getByLabel('Notes', { exact: true }).inputValue(),
          'Keep this edit through a real unauthorized response.'
        );
        await login(p);
        await p
          .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
          .waitFor();
        assert.equal(
          await p.getByLabel('Notes', { exact: true }).inputValue(),
          'Keep this edit through a real unauthorized response.'
        );
        await p.route('**/api/lookups', (r) =>
          r.fulfill({
            status: 503,
            json: {
              error: {
                code: 'temporary',
                message: 'Reference refresh service unavailable'
              }
            }
          })
        );
        await p
          .getByLabel('Notes', { exact: true })
          .fill('Keep this dirty text after a cross-tab refresh.');
        await p
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await p
          .getByText('Reference refresh service unavailable', { exact: true })
          .waitFor();
        await p.unroute('**/api/lookups');
        const other = await c.newPage();
        await other.goto(origin);
        await other
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .waitFor();
        const next = {
          version: '2',
          locations: cached.refs.locations,
          categories: cached.refs.categories,
          csrfToken: 'fixture-token-not-a-secret',
          credentials: 'fixture-not-a-secret'
        };
        await other.route('**/api/lookups', (r) => r.fulfill({ json: next }));
        await other
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await p
          .locator('[data-reference-version]')
          .filter({ hasText: 'Saved version 2' })
          .waitFor();
        await p
          .getByText(
            'Reference lists updated in another view. Draft edits are unchanged.',
            { exact: true }
          )
          .waitFor();
        assert.equal(
          await p
            .getByText('Reference refresh service unavailable', { exact: true })
            .count(),
          0
        );
        assert.equal(
          await p.getByLabel('Notes', { exact: true }).inputValue(),
          'Keep this dirty text after a cross-tab refresh.'
        );
        const accepted = await state(p);
        assert(!Object.hasOwn(accepted.refs, 'csrfToken'));
        assert(!Object.hasOwn(accepted.refs, 'credentials'));
        await p.evaluate(() => {
          window.actualPutForReferenceTest = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (value, ...args) {
            if (value?.kind === 'draft')
              throw new DOMException('Draft quota fixture', 'QuotaExceededError');
            return window.actualPutForReferenceTest.call(this, value, ...args);
          };
        });
        await p.getByRole('button', { name: 'Save draft', exact: true }).click();
        await p.locator('.save-state').filter({ hasText: 'Save failed' }).waitFor();
        const saveWarning = await p
          .locator('form.panel > div[role=status]')
          .innerText();
        await other.unroute('**/api/lookups');
        await other.route('**/api/lookups', (r) =>
          r.fulfill({ json: { ...next, version: '3' } })
        );
        await other
          .getByRole('button', { name: 'Refresh reference lists', exact: true })
          .click();
        await p
          .locator('[data-reference-version]')
          .filter({ hasText: 'Saved version 3' })
          .waitFor();
        assert.equal(
          await p.locator('form.panel > div[role=status]').innerText(),
          saveWarning
        );
        assert.match(await p.locator('.save-state').innerText(), /Save failed/);
        await p.evaluate(() => {
          IDBObjectStore.prototype.put = window.actualPutForReferenceTest;
        });
        await save(p);
        await other.close();
        await p.evaluate(
          () =>
            new Promise((resolve, reject) => {
              const q = indexedDB.open('fieldnotes-kit-v1', 2);
              q.onerror = () => reject(q.error);
              q.onsuccess = () => {
                const db = q.result,
                  tx = db.transaction('records', 'readwrite'),
                  store = tx.objectStore('records'),
                  r = store.getAll();
                r.onsuccess = () => {
                  const row = r.result.find((r) => r.kind === 'references');
                  store.put({ ...row, savedAt: Date.now() + 3600000 });
                };
                tx.oncomplete = () => {
                  db.close();
                  resolve();
                };
                tx.onerror = () => reject(tx.error);
              };
            })
        );
        await p.reload();
        await p
          .locator('[data-reference-version]')
          .filter({ hasText: 'Device time is earlier' })
          .waitFor();
        await p.screenshot({
          path: path.join(
            root,
            `.local/reference-recovery-proof/recovery-${width}.png`
          ),
          fullPage: true
        });
        results.push({
          width,
          freshDownloadHasNoFalseClockWarning: true,
          missingListsVisiblyRetainSavedValuesAndPhoto: true,
          retainedValuesWrapOutsideDisabledSelects: true,
          offlineUnlockedSignInLegendVerifiesServer: true,
          real401UnverifiesServerAndShowsLoginWithoutLosingDraft: true,
          crossTabAcceptedRefreshResolvesOnlyReferenceError: true,
          crossTabRefreshPreservesUnrelatedSaveFailure: true,
          referenceCacheOmitsCredentialFields: true,
          actualFutureSavedTimeStillWarns: true
        });
      } catch (error) {
        await p
          .screenshot({
            path: path.join(
              root,
              `.local/reference-recovery-proof/failure-${width}.png`
            ),
            fullPage: true
          })
          .catch(() => {});
        throw error;
      } finally {
        await c.close();
      }
    }
    fs.writeFileSync(
      path.join(root, '.local/reference-recovery-proof/results.json'),
      JSON.stringify(
        {
          scope:
            'Actual isolated browser regressions for independent Part05 review findings; cookie loss/503/cache deletion/quota/time fixtures are synthetic',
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
