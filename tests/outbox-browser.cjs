const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const root = path.resolve(__dirname, '..'),
  results = [],
  delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function stored(p) {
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
              records: a.result.map((r) => ({
                ...r,
                ...(r.photos
                  ? {
                      photos: r.photos.map((p) => ({
                        ...p,
                        bytesIsArrayBuffer: p.bytes instanceof ArrayBuffer,
                        byteArray: p.bytes ? Array.from(new Uint8Array(p.bytes)) : null
                      }))
                    }
                  : {})
              })),
              summaries: b.result
            });
          };
          tx.onerror = () => reject(tx.error);
        };
      })
  );
}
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
  try {
    await p
      .getByRole('heading', { name: 'Server session checked: ' + user, exact: true })
      .waitFor();
  } catch (e) {
    console.error('LOGIN VIEW', await p.locator('body').innerText());
    throw e;
  }
}
async function fill(p, title) {
  await p.getByLabel('Title', { exact: true }).fill(title);
  await p.getByLabel('Notes', { exact: true }).fill('Frozen original notes');
  await p.getByLabel('Location', { exact: true }).selectOption('hall');
  await p.getByLabel('Room', { exact: true }).selectOption('Kitchen');
  await p.getByLabel('Category', { exact: true }).selectOption('Lighting');
}
async function queue(p, title) {
  await fill(p, title);
  await p
    .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
    .click();
  await p.locator('[data-outbox-id]').filter({ hasText: title }).waitFor();
  return p.locator('[data-outbox-id]').filter({ hasText: title });
}
async function status(row, value, attempt) {
  for (let i = 0; i < 200; i++) {
    const text = await row.locator('[data-delivery-status]').innerText();
    if (
      text.startsWith(value + ' ·') &&
      (attempt === undefined || text.includes('· ' + attempt + ' attempts'))
    )
      return;
    await delay(50);
  }
  throw Error('Outbox did not reach ' + value + ': ' + (await row.innerText()));
}
(async () => {
  const { createApp } = await import('../apps/node-api/src/app.mjs');
  let loseResponse = false;
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'outbox-proof-')),
    app = createApp({
      demo: true,
      database: path.join(folder, 'fixture.sqlite3'),
      staticRoot: path.join(root, 'apps/react-web/dist'),
      beforeAcknowledgement: (_req, res) => {
        if (loseResponse) res.destroy();
      }
    }),
    server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.PWA_BROWSER || 'chrome',
      headless: true
    });
    fs.mkdirSync(path.join(root, '.local/outbox-proof'), { recursive: true });
    for (const width of [390, 1440]) {
      app.locals.db.prepare('DELETE FROM attachments').run();
      app.locals.db.prepare('DELETE FROM reports').run();
      const ctx = await browser.newContext({ viewport: { width, height: 900 } }),
        p = await ctx.newPage();
      p.setDefaultTimeout(12000);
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
      await p
        .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
        .click();
      await p.getByText('Before queueing, enter a title', { exact: false }).waitFor();
      assert.equal(
        (await stored(p)).records.filter((x) => x.kind === 'submission').length,
        0
      );
      results.push({ width, incompleteDraftCannotQueue: true });
      await p
        .getByLabel('Add photos', { exact: true })
        .setInputFiles(path.join(root, 'tests/fixtures/entrance-light.png'));
      await p.locator('.photo img').waitFor();
      await ctx.setOffline(true);
      const first = await queue(p, 'Offline original');
      await status(first, 'queued');
      let data = await stored(p),
        original = data.records.find((x) => x.kind === 'submission');
      assert.equal(original.operationId, original.id);
      assert.equal(original.photos.length, 1);
      assert(original.photos[0].bytesIsArrayBuffer);
      assert.deepEqual(
        Buffer.from(original.photos[0].byteArray),
        fs.readFileSync(path.join(root, 'tests/fixtures/entrance-light.png'))
      );
      assert.equal(
        data.summaries.find((x) => x.id === original.id).photos[0].bytes,
        undefined
      );
      assert.equal(data.summaries.find((x) => x.id === original.id).form.notes, '');
      results.push({
        width,
        offlineQueueCommitsOriginalPhotoBytesAndCompactSummary: true
      });
      await p.reload();
      await p
        .getByRole('heading', { name: 'Saved local workspace: Holmes', exact: true })
        .waitFor();
      const firstAgain = p.locator(`[data-outbox-id="${original.id}"]`);
      await status(firstAgain, 'queued');
      await p
        .getByRole('button', { name: 'Send Offline original', exact: true })
        .click();
      await p
        .getByText('Offline. The immutable snapshot stays queued.', { exact: false })
        .waitFor();
      assert.equal(
        app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n,
        0
      );
      results.push({
        width,
        offlineReloadRetainsQueueAndDoesNotAutomaticallyUpload: true
      });
      await p.getByLabel('Title', { exact: true }).fill('New independent draft');
      await p.getByLabel('Notes', { exact: true }).fill('Changed editor text');
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await p
        .locator('.save-state')
        .filter({ hasText: 'Saved on this device' })
        .waitFor();
      data = await stored(p);
      assert.equal(
        data.records.find((x) => x.id === original.id).form.notes,
        'Frozen original notes'
      );
      assert.equal(
        data.records.find((x) => x.id === original.id).form.title,
        'Offline original'
      );
      results.push({ width, newDraftEditsDoNotChangeFrozenPayload: true });
      await ctx.setOffline(false);
      await p
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await p
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .waitFor();
      loseResponse = true;
      await p
        .getByRole('button', { name: 'Send Offline original', exact: true })
        .click();
      await status(firstAgain, 'queued', 1);
      loseResponse = false;
      assert.equal(
        app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n,
        1
      );
      assert.equal(
        (await stored(p)).records.find((x) => x.id === original.id).receipt,
        null
      );
      results.push({
        width,
        actualServerCommitWithDestroyedResponseStaysUnconfirmedLocally: true
      });
      await p
        .getByRole('button', { name: 'Send Offline original', exact: true })
        .click();
      await status(firstAgain, 'sent');
      const sent = (await stored(p)).records.find((x) => x.id === original.id);
      assert.equal(
        app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n,
        1
      );
      assert.equal(sent.attempts, 2);
      assert(sent.receipt);
      assert.deepEqual(
        app.locals.db.prepare('SELECT bytes FROM attachments').get().bytes,
        fs.readFileSync(path.join(root, 'tests/fixtures/entrance-light.png'))
      );
      assert.equal(
        JSON.parse(app.locals.db.prepare('SELECT form FROM reports').get().form).notes,
        'Frozen original notes'
      );
      results.push({
        width,
        sameIdRetryCommitsOneReceiptAndExactOriginalServerBytes: true
      });
      const authRow = await queue(p, 'Session expires');
      await ctx.clearCookies();
      await authRow
        .getByRole('button', { name: 'Send Session expires', exact: true })
        .click();
      await status(authRow, 'auth');
      assert.equal(
        app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n,
        1
      );
      await login(p);
      await authRow
        .getByRole('button', { name: 'Send Session expires', exact: true })
        .click();
      await status(authRow, 'sent');
      results.push({
        width,
        expiredSessionRetainsQueueAndOriginalOwnerCanLoginThenManuallySend: true
      });
      const quotaRow = await queue(p, 'Receipt storage failure');
      await p.evaluate(() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (v, ...rest) {
          if (
            this.name === 'records' &&
            v?.kind === 'submission' &&
            v.status === 'sent'
          ) {
            IDBObjectStore.prototype.put = put;
            throw new DOMException(
              'Isolated receipt commit failure',
              'QuotaExceededError'
            );
          }
          return put.call(this, v, ...rest);
        };
      });
      await quotaRow
        .getByRole('button', { name: 'Send Receipt storage failure', exact: true })
        .click();
      await status(quotaRow, 'queued', 1);
      const before = app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n;
      await quotaRow
        .getByRole('button', { name: 'Send Receipt storage failure', exact: true })
        .click();
      await status(quotaRow, 'sent');
      assert.equal(
        app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n,
        before
      );
      results.push({
        width,
        failedLocalReceiptCommitNeverClaimsSentAndSameIdRetryRecovers: true
      });
      const blocked = await queue(p, 'Changed server choice');
      const op = (await stored(p)).records.find(
        (x) => x.form?.title === 'Changed server choice'
      );
      // Simulate server reference retirement using its actual shared domain list, not a response stub.
      const { LOOKUPS } = await import('../apps/node-api/src/reference-data.mjs');
      const old = [...LOOKUPS.categories];
      LOOKUPS.categories.splice(0, LOOKUPS.categories.length, 'Other');
      try {
        await blocked
          .getByRole('button', { name: 'Send Changed server choice', exact: true })
          .click();
        await status(blocked, 'blocked');
      } finally {
        LOOKUPS.categories.splice(0, LOOKUPS.categories.length, ...old);
      }
      assert.equal(
        await blocked
          .getByRole('button', { name: 'Send Changed server choice', exact: true })
          .count(),
        0
      );
      await blocked
        .getByRole('button', {
          name: 'Copy Changed server choice to new draft',
          exact: true
        })
        .click();
      await p
        .getByText('Copied to a new draft with a new ID.', { exact: false })
        .waitFor();
      assert.equal(
        await p.getByLabel('Notes', { exact: true }).inputValue(),
        'Frozen original notes'
      );
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await p
        .locator('.save-state')
        .filter({ hasText: 'Saved on this device' })
        .waitFor();
      const copied = (await stored(p)).records.find(
        (x) => x.kind === 'draft' && x.form.title === 'Changed server choice'
      );
      assert(copied && copied.id !== op.id);
      assert.equal(
        (await stored(p)).records.find((x) => x.id === op.id).status,
        'blocked'
      );
      results.push({
        width,
        serverValidationBlocksImmutableSnapshotAndCorrectionUsesNewId: true
      });
      await p
        .getByRole('heading', { name: 'Outbox', exact: true })
        .scrollIntoViewIfNeeded();
      await p.screenshot({
        path: path.join(root, `.local/outbox-proof/outbox-${width}.png`)
      });
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
      );
      await ctx.close();
    }
    fs.writeFileSync(
      path.join(root, '.local/outbox-proof/results.json'),
      JSON.stringify(
        {
          scope:
            'Actual built React/Node Chrome journeys at390/1440. Synthetic local accounts and fixtures. No physical/Safari/background scheduling certification.',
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
    fs.rmSync(folder, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
