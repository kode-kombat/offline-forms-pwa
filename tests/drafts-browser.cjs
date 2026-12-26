const { chromium } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  net = require('node:net'),
  assert = require('node:assert/strict'),
  { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'),
  results = [];
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function port() {
  const s = net.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const p = s.address().port;
  await new Promise((r) => s.close(r));
  return p;
}
async function rows(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const q = indexedDB.open('fieldnotes-kit-v1', 2);
        q.onsuccess = () => {
          const db = q.result,
            r = db.transaction('records').objectStore('records').getAll();
          r.onsuccess = () => {
            db.close();
            resolve(r.result.filter((x) => x.kind === 'draft'));
          };
          r.onerror = () => reject(r.error);
        };
        q.onerror = () => reject(q.error);
      })
  );
}
async function login(page, user = 'Holmes') {
  await page.getByLabel('Username', { exact: true }).fill(user);
  await page.getByLabel('Password', { exact: true }).fill('community-demo-2026');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
async function saved(page) {
  await page
    .locator('.save-state')
    .filter({ hasText: 'Saved on this device' })
    .waitFor();
}
(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'draft-proof-')),
    number = await port(),
    origin = `http://127.0.0.1:${number}`,
    server = spawn(process.execPath, ['apps/node-api/src/server.mjs'], {
      cwd: root,
      env: {
        ...process.env,
        PORT: String(number),
        DATABASE_PATH: path.join(temp, 'fixture.sqlite3'),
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
    fs.mkdirSync(path.join(root, '.local/draft-proof'), { recursive: true });
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } }),
        p = await context.newPage();
      await p.goto(origin);
      await p
        .getByText('Ready for offline reopening on this device.', { exact: true })
        .waitFor();
      await login(p);
      await p
        .getByRole('heading', { name: /Server session checked: Holmes/ })
        .waitFor();
      await p.getByLabel('Title', { exact: true }).fill('Kitchen light ' + width);
      await p
        .getByLabel('Notes', { exact: true })
        .fill('The light near the entrance does not turn on.');
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      let data = await rows(p);
      assert.equal(data.length, 1);
      assert.equal(data[0].form.notes, 'The light near the entrance does not turn on.');
      await context.setOffline(true);
      await p.reload();
      await p.getByRole('heading', { name: /Saved local workspace: Holmes/ }).waitFor();
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'The light near the entrance does not turn on.'
      );
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Saved offline after checking the switch.');
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      await p.reload();
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'Saved offline after checking the switch.'
      );
      const network = await p.evaluate(async () => {
        try {
          return (await fetch('/api/session', { cache: 'no-store' })).status;
        } catch {
          return 'network-failed';
        }
      });
      assert.equal(network, 'network-failed');
      await context.setOffline(false);
      await p
        .getByRole('heading', { name: /Server session checked: Holmes/ })
        .waitFor();
      await p.waitForFunction(
        () =>
          !document
            .querySelector('main')
            .innerText.includes('Could not reach the server.')
      );
      await p.route('**/api/session', (route) =>
        route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            error: {
              code: 'temporary',
              message: 'Temporary session-check failure fixture.'
            }
          })
        })
      );
      await p
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await p.getByRole('heading', { name: /Saved local workspace: Holmes/ }).waitFor();
      await p
        .getByText('Temporary session-check failure fixture.', { exact: true })
        .waitFor();
      await p.unroute('**/api/session');
      await p
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await p
        .getByRole('heading', { name: /Server session checked: Holmes/ })
        .waitFor();
      await p.waitForFunction(
        () =>
          !document
            .querySelector('main')
            .innerText.includes('Temporary session-check failure fixture.')
      );
      await p.route('**/api/session', (route) =>
        route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            error: { message: 'Second temporary session fixture.' }
          })
        })
      );
      await p
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await p.getByText('Second temporary session fixture.', { exact: true }).waitFor();
      await p.unroute('**/api/session');
      await p.route('**/api/session', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ user: null })
        })
      );
      await p
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await p
        .getByText('Server is reachable. Sign in again to verify this workspace.', {
          exact: true
        })
        .waitFor();
      await p.unroute('**/api/session');
      await p
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await p
        .getByRole('heading', { name: /Server session checked: Holmes/ })
        .waitFor();
      await p.waitForFunction(
        () =>
          !document
            .querySelector('main')
            .innerText.includes('Sign in again to verify this workspace.')
      );
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Unsaved text must survive a repeated server check.');
      await p
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await delay(250);
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'Unsaved text must survive a repeated server check.'
      );
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      await p.evaluate(() => {
        window.originalPut = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (value, ...rest) {
          if (value?.kind === 'draft')
            throw new DOMException('fixture quota', 'QuotaExceededError');
          return window.originalPut.call(this, value, ...rest);
        };
      });
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Keep this text after a quota failure.');
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await p.locator('.save-state').filter({ hasText: 'Save failed' }).waitFor();
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'Keep this text after a quota failure.'
      );
      assert.notEqual(
        (await rows(p))[0].form.notes,
        'Keep this text after a quota failure.'
      );
      await p
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await delay(250);
      await p.getByText('Device storage is full.', { exact: false }).waitFor();
      assert((await p.locator('.save-state').innerText()).includes('Save failed'));
      await p.evaluate(() => {
        IDBObjectStore.prototype.put = window.originalPut;
        delete window.originalPut;
      });
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      await p.waitForFunction(
        () =>
          !document.querySelector('main').innerText.includes('Device storage is full.')
      );
      await p.evaluate(() => {
        window.originalPut = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (value, ...rest) {
          const request = window.originalPut.call(this, value, ...rest);
          if (value?.kind === 'draft')
            request.addEventListener('success', () => this.transaction.abort(), {
              once: true
            });
          return request;
        };
      });
      await p
        .getByLabel('Notes', { exact: true })
        .fill('A successful request is not a committed transaction.');
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await p.locator('.save-state').filter({ hasText: 'Save failed' }).waitFor();
      assert.notEqual(
        (await rows(p))[0].form.notes,
        'A successful request is not a committed transaction.'
      );
      await p.evaluate(() => {
        IDBObjectStore.prototype.put = window.originalPut;
        delete window.originalPut;
      });
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      const second = await context.newPage();
      await second.goto(origin);
      await second.getByLabel('Notes', { exact: true }).waitFor();
      await second
        .getByLabel('Notes', { exact: true })
        .fill('The second tab has its own unsaved edit.');
      await p
        .getByLabel('Notes', { exact: true })
        .fill('The first tab commits a newer revision.');
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await saved(p);
      await second.getByRole('button', { name: 'Save draft', exact: true }).click();
      await second.locator('.save-state').filter({ hasText: 'Save failed' }).waitFor();
      assert.equal(
        await second.getByLabel('Notes', { exact: true }).inputValue(),
        'The second tab has its own unsaved edit.'
      );
      await second
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await delay(250);
      await second
        .getByText('This draft changed in another tab.', { exact: false })
        .waitFor();
      await second
        .getByRole('button', { name: 'Save separate copy', exact: true })
        .click();
      await saved(second);
      assert.equal((await rows(p)).length, 2);
      await second.close();
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Preserve these changes before sign-out.');
      await p.getByRole('button', { name: 'Sign out and lock', exact: true }).click();
      await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
      assert(
        (await rows(p)).some(
          (row) => row.form.notes === 'Preserve these changes before sign-out.'
        )
      );
      await p.reload();
      await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
      assert.equal(await p.getByLabel('Notes', { exact: true }).count(), 0);
      await login(p, 'Watson');
      await p
        .getByText('This single-account workspace belongs to another account.', {
          exact: false
        })
        .waitFor();
      assert.equal(await p.getByLabel('Notes', { exact: true }).count(), 0);
      await login(p);
      await p.getByLabel('Notes', { exact: true }).waitFor();
      assert((await rows(p)).every((row) => row.ownerId === '1'));
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Preserve this draft through deferred offline sign-out.');
      await context.setOffline(true);
      await p.getByRole('button', { name: 'Sign out and lock', exact: true }).click();
      await p
        .getByText('Locked on this device. Reconnect and retry server sign-out.', {
          exact: true
        })
        .waitFor();
      await context.setOffline(false);
      await p
        .getByText('Server sign-out completed. Local drafts remain locked.', {
          exact: true
        })
        .waitFor();
      assert.equal(
        await p
          .getByRole('button', { name: 'Retry server sign-out', exact: true })
          .count(),
        0
      );
      assert.equal(
        await p.evaluate(
          async () =>
            (await (await fetch('/api/session', { cache: 'no-store' })).json()).user
        ),
        null
      );
      await p.getByLabel('Username', { exact: true }).fill('Holmes');
      await p.getByLabel('Password', { exact: true }).fill('wrong fixture password');
      await p.getByRole('button', { name: 'Sign in', exact: true }).click();
      await p.waitForFunction(() =>
        [...document.querySelectorAll('[role=status]')].some((el) =>
          /password/i.test(el.textContent)
        )
      );
      const credentialMessage = await p.locator('[data-workspace-notice]').innerText();
      await delay(1200);
      assert.equal(
        await p.locator('[data-workspace-notice]').innerText(),
        credentialMessage
      );
      await login(p);
      await p.getByLabel('Notes', { exact: true }).waitFor();
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'Preserve this draft through deferred offline sign-out.'
      );
      await p.screenshot({
        path: path.join(root, `.local/draft-proof/draft-${width}.png`),
        fullPage: true
      });
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
      );
      results.push({
        width,
        committedSaveRestored: true,
        offlineSaveReload: true,
        privateApiNetworkOnly: true,
        dirtyTextSurvivesSessionCheck: true,
        staleNetworkAnd503SessionErrorsClearAfterRecovery: true,
        anonymousRecoveryNoticeUpdatesAfterAuthentication: true,
        quotaWarningSurvivesSessionCheck: true,
        successfulSaveRetryClearsOnlySaveWarning: true,
        conflictWarningSurvivesSessionCheck: true,
        quotaFailureNotLabelledSaved: true,
        requestSuccessFollowedByAbortNotSaved: true,
        staleRevisionRejectedAndCopied: true,
        logoutPreservesAndLocks: true,
        deferredLogoutConfirmationReplacesRetryHint: true,
        credentialWarningSurvivesLockReconciliation: true,
        wrongAccountCannotAdopt: true,
        noPageOverflow: true
      });
      await context.close();
    }
    fs.writeFileSync(
      path.join(root, '.local/draft-proof/results.json'),
      JSON.stringify(
        {
          scope:
            'Actual isolated built Chrome; not physical-device or arbitrary-storage-scale certification',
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
    await new Promise((r) => server.once('exit', r));
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
