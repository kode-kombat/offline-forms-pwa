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
  const { createApp } = await import('../apps/node-api/src/app.mjs'),
    { LOOKUPS } = await import('../apps/node-api/src/reference-data.mjs');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'retries-proof-')),
    controls = new Map();
  const app = createApp({
      demo: true,
      database: path.join(temp, 'fixture.sqlite3'),
      staticRoot: path.join(root, 'apps/react-web/dist'),
      beforeAcknowledgement: async (req, res, result) => {
        const c = controls.get(req.body.form.title);
        if (!c) return;
        c.calls.push({
          at: Date.now(),
          id: req.body.operationId,
          duplicate: result.duplicate
        });
        if (c.delay && c.calls.length === 1) {
          res
            .set('Retry-After', String(c.delay))
            .status(503)
            .json({
              error: {
                code: 'temporary',
                message: 'Actual isolated temporary acknowledgement failure.'
              }
            });
          return;
        }
        if (c.hold)
          await new Promise((r) => {
            c.release = r;
          });
      }
    }),
    server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  const count = (id) =>
    app.locals.db
      .prepare('SELECT COUNT(*) AS n FROM reports WHERE operation_id=?')
      .get(id).n;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    fs.mkdirSync(path.join(root, '.local/retry-proof'), { recursive: true });
    for (const width of [390, 1440]) {
      controls.clear();
      app.locals.db.exec('DELETE FROM attachments; DELETE FROM reports;');
      const ctx = await browser.newContext({ viewport: { width, height: 900 } }),
        p = await ctx.newPage();
      p.setDefaultTimeout(15000);
      p.on('pageerror', (e) => console.error('BROWSER ERROR', e.message));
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
      let x = await queue(p, 'Automatic first report', true);
      await status(x.row, 'sent');
      assert.equal(count(x.id), 1);
      results.push({ width, queueAutomaticallySendsWithoutManualButton: true });
      const delayed = { calls: [], delay: 8 };
      controls.set('Stored deadline report', delayed);
      x = await queue(p, 'Stored deadline report', true);
      await status(x.row, 'queued', 1);
      let saved = (await state(p)).find((r) => r.id === x.id);
      assert(saved.nextAttemptAt > delayed.calls[0].at + 7900);
      assert.equal(saved.retryNotBefore, saved.nextAttemptAt);
      assert.equal(saved.error.status, 503);
      const due = saved.nextAttemptAt;
      await x.row
        .getByRole('button', { name: 'Send Stored deadline report', exact: true })
        .click();
      await p
        .getByText('The server requested a wait until', { exact: false })
        .waitFor();
      assert.equal(delayed.calls.length, 1);
      assert.equal((await state(p)).find((r) => r.id === x.id).attempts, 1);
      results.push({
        width,
        serverRetryAfterPersistsAndManualActionCannotBypassIt: true
      });
      await p.reload();
      await p
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .waitFor();
      assert.equal((await state(p)).find((r) => r.id === x.id).nextAttemptAt, due);
      const restored = p.locator(`[data-outbox-id="${x.id}"]`);
      await delay(1200);
      assert.equal(delayed.calls.length, 1);
      await p.getByLabel('Title', { exact: true }).fill('Keep editing another draft');
      await p
        .getByLabel('Notes', { exact: true })
        .fill('A separate editor stays editable while waiting.');
      await status(restored, 'sent');
      assert.equal(count(x.id), 1);
      assert.equal(delayed.calls.length, 2);
      assert(delayed.calls[1].at >= due);
      assert.equal(delayed.calls[0].id, delayed.calls[1].id);
      assert.equal(delayed.calls[1].duplicate, true);
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'A separate editor stays editable while waiting.'
      );
      await save(p);
      results.push({
        width,
        reloadRetainsExactDeadlineAndAutomaticRetryUsesSameIdAfterDue: true
      });
      await newDraft(p);
      const held = { calls: [], hold: true };
      controls.set('Editable during send', held);
      x = await queue(p, 'Editable during send');
      for (let i = 0; i < 100 && !held.release; i++) await delay(50);
      assert(held.release);
      assert(await p.getByLabel('Notes', { exact: true }).isEnabled());
      await p.getByLabel('Title', { exact: true }).fill('Independent dirty draft');
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Do not overwrite this dirty note during background delivery.');
      await p.evaluate(() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (v, ...rest) {
          if (this.name === 'records' && v?.kind === 'draft') {
            IDBObjectStore.prototype.put = put;
            throw new DOMException('Isolated draft quota', 'QuotaExceededError');
          }
          return put.call(this, v, ...rest);
        };
      });
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await p.locator('.save-state').filter({ hasText: 'Save failed' }).waitFor();
      held.hold = false;
      held.release();
      await status(x.row, 'sent');
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'Do not overwrite this dirty note during background delivery.'
      );
      assert.match(await p.locator('.save-state').innerText(), /Save failed/);
      assert(await p.getByText('Device storage is full.', { exact: false }).count());
      assert.equal(
        JSON.parse(
          app.locals.db
            .prepare('SELECT form FROM reports WHERE operation_id=?')
            .get(x.id).form
        ).notes,
        'Original frozen notes for Editable during send'
      );
      await save(p);
      results.push({
        width,
        backgroundDeliveryDoesNotDisableEditingOrClearFailedDraftSave: true
      });
      await pause(p, true);
      await newDraft(p);
      x = await queue(p, 'Paused until resumed');
      await delay(1500);
      assert.equal(count(x.id), 0);
      await p.reload();
      await p
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .waitFor();
      assert.equal(
        await p
          .getByLabel('Automatic sync while this app is open', { exact: true })
          .isChecked(),
        false
      );
      await delay(1200);
      assert.equal(count(x.id), 0);
      const pausedRow = p.locator(`[data-outbox-id="${x.id}"]`);
      await pause(p, false);
      await status(pausedRow, 'sent');
      assert.equal(count(x.id), 1);
      results.push({ width, pausePersistsAcrossReloadThenResumeSendsSavedQueue: true });
      await p.evaluate(() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (v, ...rest) {
          if (this.name === 'records' && v?.kind === 'sync-settings') {
            IDBObjectStore.prototype.put = put;
            throw new DOMException('Isolated preference quota', 'QuotaExceededError');
          }
          return put.call(this, v, ...rest);
        };
      });
      await p
        .getByLabel('Automatic sync while this app is open', { exact: true })
        .click();
      await p
        .locator('[data-sync-preference]')
        .filter({ hasText: 'Preference was not saved' })
        .waitFor();
      assert.equal(
        await p
          .getByLabel('Automatic sync while this app is open', { exact: true })
          .isChecked(),
        true
      );
      results.push({
        width,
        failedPreferenceCommitRestoresOldModeAndShowsItsOwnError: true
      });
      await newDraft(p);
      await ctx.clearCookies();
      x = await queue(p, 'Expired account report');
      await status(x.row, 'auth');
      await delay(1200);
      assert.equal(count(x.id), 0);
      assert.equal((await state(p)).find((r) => r.id === x.id).attempts, 1);
      await login(p);
      await delay(1200);
      await status(x.row, 'auth');
      await x.row
        .getByRole('button', { name: 'Send Expired account report', exact: true })
        .click();
      await status(x.row, 'sent');
      results.push({
        width,
        authFailureStopsAutomaticRetryAndOriginalOwnerCanManuallyResume: true
      });
      const old = [...LOOKUPS.categories];
      LOOKUPS.categories.splice(0, LOOKUPS.categories.length, 'Other');
      try {
        x = await queue(p, 'Retired server category');
        await status(x.row, 'blocked');
        await delay(1200);
        assert.equal(count(x.id), 0);
        assert.equal((await state(p)).find((r) => r.id === x.id).attempts, 1);
      } finally {
        LOOKUPS.categories.splice(0, LOOKUPS.categories.length, ...old);
      }
      results.push({
        width,
        serverValidationBlocksAutomaticRepeatsWithoutChangingSnapshot: true
      });
      await pause(p, true);
      x = await queue(p, 'Abandoned accepted lease');
      const seeded = await p.evaluate(async (id) => {
        const rows = await new Promise((resolve, reject) => {
          const q = indexedDB.open('fieldnotes-kit-v1', 2);
          q.onerror = () => reject(q.error);
          q.onsuccess = () => {
            const db = q.result,
              tx = db.transaction('records'),
              r = tx.objectStore('records').get(id);
            tx.oncomplete = () => {
              db.close();
              resolve(r.result);
            };
          };
        });
        if (rows.photos.length) throw Error('Lease fixture expects no photos.');
        const session = await fetch('/api/session', { cache: 'no-store' }).then((r) =>
            r.json()
          ),
          response = await fetch('/api/submissions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': session.csrfToken
            },
            body: JSON.stringify({
              operationId: rows.operationId,
              ownerId: rows.ownerId,
              form: rows.form,
              attachments: []
            })
          });
        const receipt = await response.json();
        if (!response.ok) throw Error('Real seed request failed');
        const deadline = Date.now() + 3000;
        await new Promise((resolve, reject) => {
          const q = indexedDB.open('fieldnotes-kit-v1', 2);
          q.onsuccess = () => {
            const db = q.result,
              tx = db.transaction(['records', 'record_summaries'], 'readwrite'),
              store = tx.objectStore('records'),
              summaries = tx.objectStore('record_summaries'),
              r = store.get(id),
              s = summaries.get(id);
            r.onsuccess = () =>
              store.put({
                ...r.result,
                status: 'sending',
                attempts: 1,
                leaseUntil: deadline,
                leaseId: 'explicit-closed-view-fixture',
                receipt: null
              });
            s.onsuccess = () =>
              summaries.put({
                ...s.result,
                status: 'sending',
                attempts: 1,
                leaseUntil: deadline,
                leaseId: 'explicit-closed-view-fixture',
                receipt: null
              });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        });
        return { receipt: receipt.receipt, deadline };
      }, x.id);
      assert.equal(count(x.id), 1);
      await pause(p, false);
      await p.reload();
      await p
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .waitFor();
      const leaseRow = p.locator(`[data-outbox-id="${x.id}"]`);
      await status(leaseRow, 'sent');
      assert.equal(count(x.id), 1);
      assert.equal((await state(p)).find((r) => r.id === x.id).receipt, seeded.receipt);
      results.push({
        width,
        expiredAbandonedLeaseReopensAndRecoversExistingServerReceipt: true
      });
      const q = await ctx.newPage();
      q.setDefaultTimeout(15000);
      await q.goto(origin);
      await q
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .waitFor();
      const shared = { calls: [], hold: true };
      controls.set('Two-view automatic report', shared);
      x = await queue(p, 'Two-view automatic report');
      for (let i = 0; i < 100 && !shared.release; i++) await delay(50);
      assert(shared.release);
      await delay(1200);
      assert.equal(count(x.id), 1);
      assert.equal(shared.calls.length, 1);
      shared.hold = false;
      shared.release();
      await status(x.row, 'sent');
      await status(q.locator(`[data-outbox-id="${x.id}"]`), 'sent');
      assert.equal(shared.calls.length, 1);
      results.push({ width, twoOpenViewsAutomaticallyShareLeaseAndOneReceipt: true });
      await q.close();
      await p
        .getByRole('heading', { name: 'Automatic delivery', exact: true })
        .scrollIntoViewIfNeeded();
      await p.screenshot({
        path: path.join(root, `.local/retry-proof/retries-${width}.png`)
      });
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
      );
      await ctx.close();
    }
    fs.writeFileSync(
      path.join(root, '.local/retry-proof/results.json'),
      JSON.stringify(
        {
          scope:
            'Actual built React/Node Chrome journeys at390/1440 with explicit local SQL/transport/storage/lease fixtures. No physical-device/closed-phone timing certification.',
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
