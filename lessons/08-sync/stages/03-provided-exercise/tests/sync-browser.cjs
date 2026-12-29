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
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-dashboard-')),
    controls = new Map();
  const app = createApp({
      demo: true,
      database: path.join(temp, 'test.sqlite3'),
      staticRoot: path.join(root, 'apps/react-web/dist'),
      beforeAcknowledgement: async (req, res, result) => {
        const c = controls.get(req.body.form.title);
        if (!c) return;
        c.calls.push({ at: Date.now(), id: req.body.operationId });
        if (c.delay) {
          res
            .set('Retry-After', String(c.delay))
            .status(503)
            .json({
              error: { code: 'temporary', message: 'Actual isolated service wait.' }
            });
          return;
        }
        if (c.hold) await new Promise((resolve) => (c.release = resolve));
      }
    }),
    server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  const reportCount = (id) =>
    app.locals.db
      .prepare('SELECT COUNT(*) AS n FROM reports WHERE operation_id=?')
      .get(id).n;
  async function batch(p) {
    await p.getByRole('button', { name: 'Sync all unsynced', exact: true }).click();
    await p
      .locator('[data-batch-status]')
      .filter({ hasText: /Sync all (finished|stopped):/ })
      .waitFor();
  }
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    fs.mkdirSync(path.join(root, '.local/sync-proof'), { recursive: true });
    for (const width of [390, 1440]) {
      controls.clear();
      app.locals.db.exec('DELETE FROM attachments; DELETE FROM reports;');
      const ctx = await browser.newContext({ viewport: { width, height: 900 } }),
        p = await ctx.newPage();
      p.setDefaultTimeout(15000);
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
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
      await pause(p, true);
      const first = await queue(p, 'Batch first report', true),
        second = await queue(p, 'Batch second report', true),
        third = await queue(p, 'Batch third report', true);
      await p.getByLabel('Title', { exact: true }).fill('Different editor draft');
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Keep these unsaved editor notes during bulk sync.');
      await batch(p);
      for (const x of [first, second, third]) {
        await status(x.row, 'sent');
        assert.equal(reportCount(x.id), 1);
      }
      assert.match(
        await p.locator('[data-batch-status]').innerText(),
        /3 sent, 0 failed, 0 skipped/
      );
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'Keep these unsaved editor notes during bulk sync.'
      );
      assert.equal(
        await p
          .getByLabel('Automatic sync while this app is open', { exact: true })
          .isChecked(),
        false
      );
      assert.equal(await p.locator('[data-status-count="sent"]').innerText(), '3');
      await first.row
        .getByText('Recent delivery history for Batch first report', { exact: true })
        .click();
      assert.match(await first.row.innerText(), /Server receipt/);
      assert.deepEqual(
        (await state(p)).find((r) => r.id === first.id).history.map((x) => x.status),
        ['sending', 'sent']
      );
      results.push({
        width,
        sequentialManualAllSendsThreeOriginalOperationsWithPhotosWhilePaused: true,
        dirtyEditorPreserved: true,
        receiptHistoryStored: true
      });
      await save(p);
      const waitControl = { calls: [], delay: 60 };
      controls.set('Wait for server report', waitControl);
      const waiting = await queue(p, 'Wait for server report', true);
      await waiting.row
        .getByRole('button', { name: 'Send Wait for server report', exact: true })
        .click();
      await status(waiting.row, 'queued', 1);
      const future = (await state(p)).find((r) => r.id === waiting.id);
      assert(future.retryNotBefore > Date.now() + 55000);
      const normal = await queue(p, 'Later eligible report');
      await batch(p);
      await status(normal.row, 'sent');
      await status(waiting.row, 'queued', 1);
      assert.equal(waitControl.calls.length, 1);
      assert.equal(reportCount(normal.id), 1);
      results.push({
        width,
        manualAllSkipsServerMinimumAndContinuesOtherOriginalRows: true
      });
      // Reject a changed protected reference using an actual same-origin API response fixture.
      const blocked = await queue(p, 'Rejected choice report');
      await p.route('**/api/submissions', async (route) => {
        const b = route.request().postDataJSON();
        if (b.form.title === 'Rejected choice report')
          await route.fulfill({
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({
              error: { code: 'validation', message: 'Actual isolated rejected choice.' }
            })
          });
        else await route.continue();
      });
      await blocked.row
        .getByRole('button', { name: 'Send Rejected choice report', exact: true })
        .click();
      await status(blocked.row, 'blocked');
      await p.unroute('**/api/submissions');
      await p.getByLabel('Delivery status', { exact: true }).selectOption('blocked');
      assert.equal(await p.locator('[data-outbox-id]').count(), 1);
      await p
        .getByLabel('Find a queued snapshot', { exact: true })
        .fill('rejected choice');
      assert.equal(await p.locator('[data-outbox-id]').count(), 1);
      assert.match(
        await p.locator('[data-outbox-id]').innerText(),
        /Copy to a new draft/
      );
      await p.getByLabel('Find a queued snapshot', { exact: true }).fill('no match');
      await p
        .getByText('No snapshots match this search and status.', { exact: true })
        .waitFor();
      await p.getByLabel('Find a queued snapshot', { exact: true }).fill('');
      await p.getByLabel('Delivery status', { exact: true }).selectOption('all');
      await batch(p);
      assert.equal(reportCount(blocked.id), 0);
      await status(blocked.row, 'blocked');
      results.push({
        width,
        blockedRowsHaveActionableErrorAndAreExcludedFromManualAll: true,
        searchAndStatusFilterNoMatchWork: true
      });
      const held = { calls: [], hold: true };
      controls.set('Held bulk report', held);
      const hold = await queue(p, 'Held bulk report');
      const after = await queue(p, 'After held report');
      await p.getByRole('button', { name: 'Sync all unsynced', exact: true }).click();
      for (let i = 0; i < 100 && !held.release; i++) await delay(30);
      assert(held.release);
      await status(hold.row, 'sending');
      assert.equal(reportCount(after.id), 0);
      assert(await p.getByLabel('Notes', { exact: true }).isEnabled());
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Different dirty text while batch held.');
      await p
        .getByRole('button', { name: 'Stop after current attempt', exact: true })
        .click();
      held.hold = false;
      held.release();
      await p
        .locator('[data-batch-status]')
        .filter({ hasText: 'Sync all stopped:' })
        .waitFor();
      await status(hold.row, 'sent');
      await status(after.row, 'queued', 0);
      assert.equal(reportCount(after.id), 0);
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'Different dirty text while batch held.'
      );
      results.push({
        width,
        stopAfterCurrentRetainsRemainingQueueAndDirtyEditor: true
      });
      await batch(p);
      await status(after.row, 'sent');
      // Real cookie removal: batch's account preflight must not adopt local work.
      const auth = await queue(p, 'Needs original account');
      await ctx.clearCookies();
      await batch(p);
      assert.match(
        await p.locator('[data-batch-status]').innerText(),
        /Sign in again as the original account/
      );
      assert.equal(reportCount(auth.id), 0);
      assert.equal((await state(p)).find((r) => r.id === auth.id).attempts, 0);
      await login(p);
      await batch(p);
      await status(auth.row, 'sent');
      assert.equal(reportCount(auth.id), 1);
      results.push({
        width,
        anonymousBatchPreflightStopsWithoutAttemptAndOriginalReloginManualAllRecovers: true
      });
      // Local metadata fixture for search pagination: no photos are copied into list summaries.
      await p.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const q = indexedDB.open('fieldnotes-kit-v1', 2);
          q.onsuccess = () => resolve(q.result);
          q.onerror = () => reject(q.error);
        });
        await new Promise((resolve, reject) => {
          const tx = db.transaction(['records', 'record_summaries'], 'readwrite'),
            store = tx.objectStore('records'),
            q = store.getAll();
          q.onsuccess = () => {
            const original = q.result.find(
              (r) => r.kind === 'submission' && r.status === 'sent'
            );
            for (let i = 0; i < 25; i++) {
              const row = {
                ...original,
                id: crypto.randomUUID(),
                operationId: crypto.randomUUID(),
                form: { ...original.form, title: 'Scale fixture ' + i },
                photos: [],
                history: []
              };
              store.put(row);
              tx.objectStore('record_summaries').put({
                ...row,
                form: { ...row.form, notes: '' }
              });
            }
          };
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
        db.close();
      });
      await p.reload();
      await p.getByLabel('Delivery status', { exact: true }).waitFor();
      await p
        .getByLabel('Find a queued snapshot', { exact: true })
        .fill('Scale fixture');
      assert.equal(await p.locator('[data-outbox-id]').count(), 20);
      await p.getByRole('button', { name: 'Show more snapshots', exact: true }).click();
      assert.equal(await p.locator('[data-outbox-id]').count(), 25);
      await p
        .getByLabel('Find a queued snapshot', { exact: true })
        .fill('Scale fixture 24');
      assert.equal(await p.locator('[data-outbox-id]').count(), 1);
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
      );
      assert.deepEqual(errors, []);
      await p
        .getByRole('heading', { name: 'Outbox', exact: true })
        .scrollIntoViewIfNeeded();
      await p.screenshot({
        path: path.join(root, `.local/sync-proof/dashboard-${width}.png`)
      });
      results.push({
        width,
        twentyRowPaginationAndSearchAcrossEntireMetadataCollection: true,
        noHorizontalOverflow: true,
        noBrowserErrors: true
      });
      await ctx.close();
    }
    fs.writeFileSync(
      path.join(root, '.local/sync-proof/results.json'),
      JSON.stringify(
        {
          scope:
            'Actual local built React/Node Chrome390/1440 with explicit acknowledgement/422/metadata fixtures. No physical-device/public-hosting certification.',
          results
        },
        null,
        2
      ) + '\n'
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    for (const c of controls.values()) c.release?.();
    await browser?.close();
    await new Promise((r) => server.close(r));
    app.locals.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
