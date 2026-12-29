const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '..'),
  results = [],
  delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function login(p, user = 'Holmes') {
  await p.getByLabel('Username', { exact: true }).fill(user);
  await p.getByLabel('Password', { exact: true }).fill('community-demo-2026');
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
  if (user === 'Holmes') {
    await p
      .getByRole('heading', { name: 'Server session checked: ' + user, exact: true })
      .waitFor();
    if (
      await p
        .getByLabel('Automatic sync while this app is open', { exact: true })
        .isChecked()
    ) {
      await p
        .getByLabel('Automatic sync while this app is open', { exact: true })
        .uncheck();
      await p
        .locator('[data-sync-status]')
        .filter({ hasText: 'Automatic sync is paused' })
        .waitFor();
    }
  }
}
async function fill(p) {
  await p.getByLabel('Title', { exact: true }).fill('Shared frozen form');
  await p.getByLabel('Notes', { exact: true }).fill('The shared original notes');
  await p.getByLabel('Location', { exact: true }).selectOption('hall');
  await p.getByLabel('Room', { exact: true }).selectOption('Kitchen');
  await p.getByLabel('Category', { exact: true }).selectOption('Lighting');
}
async function rows(p) {
  return p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const q = indexedDB.open('fieldnotes-kit-v1', 2);
        q.onsuccess = () => {
          const db = q.result,
            tx = db.transaction('records'),
            r = tx.objectStore('records').getAll();
          tx.oncomplete = () => {
            db.close();
            resolve(
              r.result.map((x) => ({
                id: x.id,
                kind: x.kind,
                status: x.status,
                form: x.form,
                operationId: x.operationId,
                receipt: x.receipt
              }))
            );
          };
        };
        q.onerror = () => reject(q.error);
      })
  );
}
(async () => {
  const { createApp } = await import('../apps/node-api/src/app.mjs');
  let hold = false,
    release;
  const app = createApp({
      demo: true,
      staticRoot: path.join(root, 'apps/react-web/dist'),
      beforeAcknowledgement: async () => {
        if (hold)
          await new Promise((r) => {
            release = r;
          });
      }
    }),
    server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const width of [390, 1440]) {
      app.locals.db.exec('DELETE FROM attachments; DELETE FROM reports;');
      const ctx = await browser.newContext({ viewport: { width, height: 900 } }),
        p = await ctx.newPage();
      p.setDefaultTimeout(12000);
      await p.goto(origin);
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
      await fill(p);
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await p
        .locator('.save-state')
        .filter({ hasText: 'Saved on this device' })
        .waitFor();
      const q = await ctx.newPage();
      q.setDefaultTimeout(12000);
      await q.goto(origin);
      await q
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .waitFor();
      assert.equal(
        await q.getByLabel('Title', { exact: true }).inputValue(),
        'Shared frozen form'
      );
      await q
        .getByLabel('Notes', { exact: true })
        .fill('Keep another tab’s unsaved notes');
      // Abort only the draft-to-outbox put in the real transaction. The prior save remains valid.
      await p.evaluate(() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (v, ...rest) {
          if (
            this.name === 'records' &&
            v?.kind === 'submission' &&
            v.status === 'queued' &&
            v.attempts === 0
          ) {
            IDBObjectStore.prototype.put = put;
            throw new DOMException(
              'Isolated outbox transaction abort',
              'QuotaExceededError'
            );
          }
          return put.call(this, v, ...rest);
        };
      });
      await p
        .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
        .click();
      await p.getByText('Isolated outbox transaction abort', { exact: true }).waitFor();
      assert.equal((await rows(p)).filter((x) => x.kind === 'submission').length, 0);
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'The shared original notes'
      );
      results.push({
        width,
        queueTransactionAbortKeepsOriginalSavedDraftAndEditor: true
      });
      await p
        .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
        .click();
      await p.locator('[data-outbox-id]').waitFor();
      const row = (await rows(p)).find((x) => x.kind === 'submission');
      assert.equal(row.operationId, row.id);
      await q.getByRole('button', { name: 'Save draft', exact: true }).click();
      await q
        .getByText('This draft changed in another tab.', { exact: false })
        .waitFor();
      assert.equal(
        await q.getByLabel('Notes', { exact: true }).inputValue(),
        'Keep another tab’s unsaved notes'
      );
      assert.equal(
        (await rows(q)).find((x) => x.id === row.id).form.notes,
        'The shared original notes'
      );
      await q.getByRole('button', { name: 'Save separate copy', exact: true }).click();
      await q
        .getByText('Saved a separate draft. The original remains intact.', {
          exact: true
        })
        .waitFor();
      results.push({
        width,
        staleTabCannotOverwriteQueuedOriginalAndCanSaveNewCopy: true
      });
      hold = true;
      await p
        .getByRole('button', { name: 'Send Shared frozen form', exact: true })
        .click();
      for (let i = 0; i < 200 && !release; i++) await delay(50);
      assert(release);
      await q
        .getByRole('button', { name: 'Send Shared frozen form', exact: true })
        .click();
      await q
        .getByText('Another view is sending this snapshot.', { exact: false })
        .waitFor();
      assert.equal(
        app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n,
        1
      );
      hold = false;
      release();
      release = null;
      await p
        .locator('[data-outbox-id] [data-delivery-status]')
        .filter({ hasText: 'sent ·' })
        .waitFor();
      await q
        .locator('[data-outbox-id] [data-delivery-status]')
        .filter({ hasText: 'sent ·' })
        .waitFor();
      await q.getByText('This snapshot is sent.', { exact: false }).waitFor();
      assert.equal(
        await q
          .getByText('Another view is sending this snapshot.', { exact: false })
          .count(),
        0
      );
      assert.equal(
        app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n,
        1
      );
      results.push({
        width,
        actualPendingSendLeaseRejectsSecondTabThenReceiptReconciles: true
      });
      const expectedReceipt = (await rows(p)).find((x) => x.id === row.id).receipt;
      // A receipt broadcast during another operation must be reconciled afterwards.
      await fill(p);
      await p.getByLabel('Title', { exact: true }).fill('Busy receiver snapshot');
      await p
        .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
        .click();
      await q
        .locator('[data-outbox-id]')
        .filter({ hasText: 'Busy receiver snapshot' })
        .waitFor();
      let releaseLists;
      const listGate = new Promise((r) => {
        releaseLists = r;
      });
      await q.route('**/api/lookups', async (route) => {
        await listGate;
        await route.continue();
      });
      await q
        .getByRole('button', { name: 'Refresh reference lists', exact: true })
        .click();
      await q.waitForFunction(() =>
        [...document.querySelectorAll('button')].some(
          (b) => b.textContent === 'Refresh reference lists' && b.disabled
        )
      );
      await p
        .getByRole('button', { name: 'Send Busy receiver snapshot', exact: true })
        .click();
      await p
        .locator('[data-outbox-id]')
        .filter({ hasText: 'Busy receiver snapshot' })
        .locator('[data-delivery-status]')
        .filter({ hasText: 'sent ·' })
        .waitFor();
      assert.equal(
        (await rows(q)).find((x) => x.form?.title === 'Busy receiver snapshot').status,
        'sent'
      );
      releaseLists();
      await q
        .locator('[data-outbox-id]')
        .filter({ hasText: 'Busy receiver snapshot' })
        .locator('[data-delivery-status]')
        .filter({ hasText: 'sent ·' })
        .waitFor();
      await q.unroute('**/api/lookups');
      results.push({
        width,
        receiptBroadcastWhileReferenceRefreshBusyReconcilesAfterCompletion: true
      });
      // Also recover a user action when broadcasts are unavailable in a browser view.
      const quiet = await ctx.newPage();
      quiet.setDefaultTimeout(12000);
      await quiet.addInitScript(() => {
        window.BroadcastChannel = undefined;
      });
      await fill(p);
      await p.getByLabel('Title', { exact: true }).fill('No channel snapshot');
      await p
        .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
        .click();
      await p
        .locator('[data-outbox-id]')
        .filter({ hasText: 'No channel snapshot' })
        .waitFor();
      await quiet.goto(origin);
      await quiet
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .waitFor();
      await quiet
        .getByRole('button', { name: 'Send No channel snapshot', exact: true })
        .waitFor();
      await p
        .getByRole('button', { name: 'Send No channel snapshot', exact: true })
        .click();
      await p
        .locator('[data-outbox-id]')
        .filter({ hasText: 'No channel snapshot' })
        .locator('[data-delivery-status]')
        .filter({ hasText: 'sent ·' })
        .waitFor();
      await quiet
        .getByRole('button', { name: 'Send No channel snapshot', exact: true })
        .click();
      await quiet
        .locator('[data-outbox-id]')
        .filter({ hasText: 'No channel snapshot' })
        .locator('[data-delivery-status]')
        .filter({ hasText: 'sent ·' })
        .waitFor();
      results.push({
        width,
        manualAlreadySentActionRefreshesStaleViewWithoutAnotherServerReport: true
      });
      await quiet.close();
      await q.getByRole('button', { name: 'Sign out and lock', exact: true }).click();
      await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
      assert.equal(await p.locator('[data-outbox-id]').count(), 0);
      await login(p, 'Watson');
      await p
        .getByText('This single-account workspace belongs to another account.', {
          exact: false
        })
        .waitFor();
      assert.equal(await p.locator('[data-outbox-id]').count(), 0);
      assert.equal((await rows(p)).find((x) => x.id === row.id).status, 'sent');
      await login(p);
      await p
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .waitFor();
      await p.locator(`[data-outbox-id="${row.id}"]`).waitFor();
      assert.equal(
        (await rows(p)).find((x) => x.id === row.id).receipt,
        expectedReceipt
      );
      results.push({
        width,
        lockHidesQueueAndDifferentAccountCannotAdoptOriginalHistory: true
      });
      await ctx.close();
    }
    fs.writeFileSync(
      path.join(root, '.local/outbox-proof/concurrency-results.json'),
      JSON.stringify(
        {
          scope:
            'Actual built React/Node two-tab journeys, synthetic owned fixtures and transaction/transport injection; not exhaustive interleaving proof.',
          results
        },
        null,
        2
      ) + '\n'
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    hold = false;
    release?.();
    await browser?.close();
    await new Promise((r) => server.close(r));
    app.locals.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
