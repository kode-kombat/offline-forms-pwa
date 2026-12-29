import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
// Regression probes originally authored by the independent Part08 reviewer.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  out = path.join(root, '.local/sync-coordination-proof'),
  require = createRequire(root + '/package.json'),
  { chromium } = require('playwright'),
  { createApp } = await import(pathToFileURL(root + '/apps/node-api/src/app.mjs'));
fs.mkdirSync(out, { recursive: true });
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'independent-sync-')),
  dist = temp + '/dist';
fs.cpSync(root + '/apps/react-web/dist', dist, { recursive: true });
const controls = new Map(),
  results = {};
let browser;
const app = createApp({
    demo: true,
    database: temp + '/proof.sqlite3',
    staticRoot: dist,
    beforeAcknowledgement: async (req, res) => {
      const c = controls.get(req.body.form.title);
      if (!c) return;
      c.calls = (c.calls || 0) + 1;
      if (c.hold) await new Promise((r) => (c.release = r));
      if (c.fail)
        res
          .status(503)
          .set('Retry-After', '60')
          .json({
            error: { code: 'temporary', message: 'Independent service failure.' }
          });
    }
  }),
  server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = (p) =>
  p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const q = indexedDB.open('fieldnotes-kit-v1', 2);
        q.onsuccess = () => {
          const db = q.result,
            r = db.transaction('records').objectStore('records').getAll();
          r.onsuccess = () => {
            resolve(r.result);
            db.close();
          };
          r.onerror = () => reject(r.error);
        };
      })
  );
async function context() {
  const c = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await c.addInitScript(() => {
    window._reviewOnline = true;
    Object.defineProperty(navigator, 'onLine', { get: () => window._reviewOnline });
  });
  return c;
}
async function login(p) {
  p.setDefaultTimeout(12000);
  await p.goto(origin);
  await p.getByLabel('Username', { exact: true }).fill('Holmes');
  await p.getByLabel('Password', { exact: true }).fill('community-demo-2026');
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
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
}
async function pause(p) {
  await p
    .getByLabel('Automatic sync while this app is open', { exact: true })
    .uncheck();
  await p
    .locator('[data-sync-preference]')
    .filter({ hasText: 'saved on this device' })
    .waitFor();
}
async function queue(p, title) {
  await p.getByLabel('Title', { exact: true }).fill(title);
  await p.getByLabel('Notes', { exact: true }).fill('Original ' + title);
  await p.getByLabel('Location', { exact: true }).selectOption('hall');
  await p.getByLabel('Room', { exact: true }).selectOption('Kitchen');
  await p.getByLabel('Category', { exact: true }).selectOption('Lighting');
  await p
    .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
    .click();
  const row = p.locator('[data-outbox-id]').filter({ hasText: title });
  await row.waitFor();
  return { id: await row.getAttribute('data-outbox-id'), row };
}
const wait = async (fn) => {
  for (let i = 0; i < 350; i++) {
    if (await fn()) return;
    await sleep(25);
  }
  throw Error('Independent gate did not arrive');
};
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  // Automatic session probe begins first; manual batch preflight is held separately.
  {
    const c = await context(),
      p = await c.newPage();
    await login(p);
    await p.evaluate(() => {
      window._reviewOnline = false;
      dispatchEvent(new Event('offline'));
    });
    const a = await queue(p, 'Race oldest'),
      b = await queue(p, 'Race second'),
      d = await queue(p, 'Race third');
    let gets = 0,
      releaseAuto,
      releaseBatch;
    await p.route('**/api/session', async (route) => {
      const n = ++gets;
      if (n === 1) await new Promise((r) => (releaseAuto = r));
      if (n === 2) await new Promise((r) => (releaseBatch = r));
      await route.continue();
    });
    const ctl = { hold: true };
    controls.set('Race oldest', ctl);
    await p.evaluate(() => (window._reviewOnline = true));
    await wait(() => releaseAuto);
    await p.getByRole('button', { name: 'Sync all unsynced', exact: true }).click();
    await wait(() => releaseBatch);
    releaseAuto();
    await sleep(300);
    assert(!ctl.release, 'An automatic tick resumed under a running manual batch');
    releaseBatch();
    await wait(() => ctl.release);
    ctl.hold = false;
    ctl.release();
    await p
      .locator('[data-batch-status]')
      .filter({ hasText: /Sync all (finished|stopped):/ })
      .waitFor();
    const current = (await rows(p)).filter((r) => [a.id, b.id, d.id].includes(r.id));
    assert.match(
      await p.locator('[data-batch-status]').innerText(),
      /finished: 3 sent, 0 failed, 0 skipped; 0 not attempted/
    );
    assert(current.every((r) => r.status === 'sent' && r.attempts === 1));
    results.schedulerPreflightBatchRace = {
      batchStatus: await p.locator('[data-batch-status]').innerText(),
      rows: current.map((r) => ({
        id: r.id,
        title: r.form.title,
        status: r.status,
        attempts: r.attempts
      })),
      serverReportCount: app.locals.db
        .prepare('SELECT COUNT(*) AS n FROM reports WHERE operation_id IN (?,?,?)')
        .get(a.id, b.id, d.id).n
    };
    await p.screenshot({ path: out + '/scheduler-batch-390.png', fullPage: true });
    ctl.hold = false;
    ctl.release();
    await c.close();
  }
  // Server account disappears only after first actual successful send; remaining row must stop untouched.
  {
    const c = await context(),
      p = await c.newPage();
    await login(p);
    await pause(p);
    const a = await queue(p, 'Mid auth first'),
      b = await queue(p, 'Mid auth second'),
      d = await queue(p, 'Mid auth untouched');
    const ctl = { hold: true };
    controls.set('Mid auth first', ctl);
    await p.getByRole('button', { name: 'Sync all unsynced', exact: true }).click();
    await wait(() => ctl.release);
    await p.route('**/api/session', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ user: null })
      })
    );
    ctl.hold = false;
    ctl.release();
    await p
      .locator('[data-batch-status]')
      .filter({ hasText: /Sync all (finished|stopped):/ })
      .waitFor();
    const current = (await rows(p)).filter((r) => [a.id, b.id, d.id].includes(r.id));
    assert.equal(current.find((r) => r.id === b.id).status, 'auth');
    assert.equal(current.find((r) => r.id === d.id).attempts, 0);
    assert.match(
      await p.locator('[data-batch-status]').innerText(),
      /stopped:.*original server account.*1 sent, 1 failed, 0 skipped; 1 not attempted/
    );
    results.midBatchAnonymousStop = {
      batchStatus: await p.locator('[data-batch-status]').innerText(),
      rows: current.map((r) => ({
        title: r.form.title,
        status: r.status,
        attempts: r.attempts
      }))
    };
    await p.screenshot({ path: out + '/mid-batch-auth-390.png', fullPage: true });
    await c.close();
  }
  // Failures continue, server minimum and competing real lease skip, failed draft warning survives.
  {
    const c = await context(),
      p = await c.newPage();
    await login(p);
    await pause(p);
    const a = await queue(p, 'Adverse validation'),
      b = await queue(p, 'Adverse service'),
      good = await queue(p, 'Adverse success'),
      future = await queue(p, 'Adverse minimum'),
      leased = await queue(p, 'Adverse leased');
    controls.set('Adverse service', { fail: true });
    const leaseCtl = { hold: true };
    controls.set('Adverse leased', leaseCtl);
    await p.route('**/api/submissions', (route) => {
      const b = route.request().postDataJSON();
      return b.form.title === 'Adverse validation'
        ? route.fulfill({
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({
              error: {
                code: 'validation',
                message: 'Independent protected validation failure'
              }
            })
          })
        : route.continue();
    });
    await p.evaluate(
      (id) =>
        new Promise((resolve) => {
          const q = indexedDB.open('fieldnotes-kit-v1', 2);
          q.onsuccess = () => {
            const db = q.result,
              tx = db.transaction(['records', 'record_summaries'], 'readwrite'),
              s = tx.objectStore('records'),
              r = s.get(id);
            r.onsuccess = () => {
              const row = {
                ...r.result,
                retryNotBefore: Date.now() + 120000,
                nextAttemptAt: Date.now() + 120000
              };
              s.put(row);
              tx.objectStore('record_summaries').put({
                ...row,
                form: { ...row.form, notes: '' }
              });
            };
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        }),
      future.id
    );
    await p.reload();
    await p
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    const q = await c.newPage();
    await q.goto(origin);
    await q
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    await q
      .locator(`[data-outbox-id="${leased.id}"]`)
      .getByRole('button', { name: 'Send Adverse leased', exact: true })
      .click();
    await wait(() => leaseCtl.release);
    await p.getByLabel('Notes', { exact: true }).fill('Keep this failing dirty draft.');
    await p.evaluate(() => {
      const old = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, ...args) {
        if (this.name === 'records' && v?.kind === 'draft')
          throw new DOMException('Independent draft quota', 'QuotaExceededError');
        return old.call(this, v, ...args);
      };
    });
    await p.getByRole('button', { name: 'Save draft', exact: true }).click();
    await p.locator('.save-state').filter({ hasText: 'Save failed' }).waitFor();
    const warning = await p.locator('form.panel > div[role=status]').innerText();
    await p.getByRole('button', { name: 'Sync all unsynced', exact: true }).click();
    await p
      .locator('[data-batch-status]')
      .filter({ hasText: /Sync all (finished|stopped):/ })
      .waitFor();
    const current = await rows(p);
    assert.equal(current.find((r) => r.id === a.id).status, 'blocked');
    assert.equal(current.find((r) => r.id === b.id).status, 'queued');
    assert.equal(current.find((r) => r.id === good.id).status, 'sent');
    assert.equal(current.find((r) => r.id === future.id).attempts, 0);
    assert.equal(current.find((r) => r.id === leased.id).attempts, 1);
    assert.equal(
      await p.getByLabel('Notes', { exact: true }).inputValue(),
      'Keep this failing dirty draft.'
    );
    assert.equal(await p.locator('form.panel > div[role=status]').innerText(), warning);
    results.adversePassContinuesAndPreservesDirtyWarning = {
      batchStatus: await p.locator('[data-batch-status]').innerText(),
      validationHistory: current
        .find((r) => r.id === a.id)
        .history.map((x) => x.status),
      successHistory: current
        .find((r) => r.id === good.id)
        .history.map((x) => x.status),
      serverMinimumAttempts: 0,
      liveLeaseAttempts: 1,
      dirtyWarningPreserved: true
    };
    leaseCtl.hold = false;
    leaseCtl.release();
    await c.close();
  }
  fs.writeFileSync(out + '/results.json', JSON.stringify(results, null, 2) + '\n');
  console.log(JSON.stringify(results, null, 2));
} finally {
  for (const c of controls.values()) c.release?.();
  await browser?.close();
  await new Promise((r) => server.close(r));
  app.locals.close();
  fs.rmSync(temp, { recursive: true, force: true });
}
