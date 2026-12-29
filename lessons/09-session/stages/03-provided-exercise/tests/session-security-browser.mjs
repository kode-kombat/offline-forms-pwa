import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
// Regression probes originally authored by the independent Part09 reviewer.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  out = path.join(root, '.local/session-security-proof'),
  require = createRequire(root + '/package.json'),
  { chromium } = require('playwright'),
  { createApp } = await import(pathToFileURL(root + '/apps/node-api/src/app.mjs'));
fs.mkdirSync(out, { recursive: true });
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'independent-session-')),
  dist = temp + '/dist';
fs.cpSync(root + '/apps/react-web/dist', dist, { recursive: true });
let browser;
const results = {},
  app = createApp({ demo: true, database: temp + '/proof.sqlite3', staticRoot: dist }),
  server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  expire = () =>
    app.locals.db.exec("UPDATE sessions SET data=json_set(data,'$.accessUntil',0)"),
  revoke = () => app.locals.db.exec('DELETE FROM sessions'),
  hash = (b) => createHash('sha256').update(b).digest('hex');
const count = (id) =>
  app.locals.db
    .prepare('SELECT COUNT(*) AS n FROM reports WHERE operation_id=?')
    .get(id).n;
const rows = (p) =>
  p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const q = indexedDB.open('fieldnotes-kit-v1', 2);
        q.onsuccess = () => {
          const db = q.result,
            r = db.transaction('records').objectStore('records').getAll();
          r.onsuccess = () => {
            resolve(
              r.result.map((x) => ({
                ...x,
                photos: x.photos?.map((y) => ({ ...y, bytes: y.bytes.byteLength }))
              }))
            );
            db.close();
          };
          r.onerror = () => reject(r.error);
        };
      })
  );
async function setup() {
  const c = await browser.newContext({ viewport: { width: 390, height: 900 } }),
    p = await c.newPage();
  p.setDefaultTimeout(14000);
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
  await p
    .getByLabel('Automatic sync while this app is open', { exact: true })
    .uncheck();
  await p
    .locator('[data-sync-preference]')
    .filter({ hasText: 'saved on this device' })
    .waitFor();
  return { c, p };
}
async function queue(p, title) {
  await p.getByLabel('Title', { exact: true }).fill(title);
  await p.getByLabel('Notes', { exact: true }).fill('Original ' + title);
  await p.getByLabel('Location', { exact: true }).selectOption('hall');
  await p.getByLabel('Room', { exact: true }).selectOption('Kitchen');
  await p.getByLabel('Category', { exact: true }).selectOption('Lighting');
  await p
    .getByLabel('Add photos', { exact: true })
    .setInputFiles(root + '/tests/fixtures/entrance-light.png');
  await p.locator('.photo img').waitFor();
  await p
    .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
    .click();
  const row = p.locator('[data-outbox-id]').filter({ hasText: title });
  await row.waitFor();
  return { id: await row.getAttribute('data-outbox-id'), row };
}
async function state(row, s) {
  await row
    .locator('[data-delivery-status]')
    .filter({ hasText: s + ' ·' })
    .waitFor();
}
const wait = async (fn) => {
  for (let i = 0; i < 500; i++) {
    if (await fn()) return;
    await sleep(20);
  }
  throw Error('Independent gate did not arrive');
};
const global = (p) => p.locator('form.panel > div[role=status]');
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  // One renewal and one replay only even if a protected endpoint keeps rejecting short access.
  {
    const { c, p } = await setup();
    const x = await queue(p, 'Bounded replay original');
    expire();
    let renew = 0,
      reads = 0;
    await p.route('**/api/renew', (r) => {
      renew++;
      return r.continue();
    });
    await p.route('**/api/lookups', (r) => {
      reads++;
      return r.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          error: {
            code: 'access_expired',
            message: 'Independent repeated access expiry'
          }
        })
      });
    });
    await p
      .getByRole('button', { name: 'Refresh reference lists', exact: true })
      .click();
    await p
      .locator('[data-reference-status]')
      .filter({ hasText: 'Refresh failed' })
      .waitFor();
    await sleep(300);
    assert.equal(renew, 1);
    assert.equal(reads, 2);
    assert.equal(count(x.id), 0);
    results.oneRenewalOneReplayBound = {
      renewals: renew,
      protectedReads: reads,
      originalAttempts: (await rows(p)).find((r) => r.id === x.id).attempts
    };
    await c.close();
  }
  // Renewal CSRF denial does not recurse; an explicit subsequent verified check recovers.
  {
    const { c, p } = await setup();
    const x = await queue(p, 'CSRF bounded renewal');
    expire();
    let renew = 0;
    await p.route('**/api/renew', (r) => {
      renew++;
      return r.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'csrf', message: 'Independent renewal CSRF denial' }
        })
      });
    });
    await p
      .getByRole('button', { name: 'Refresh reference lists', exact: true })
      .click();
    await p
      .locator('[data-session-recovery]')
      .filter({ hasText: 'Access could not renew' })
      .waitFor();
    await sleep(300);
    assert.equal(renew, 1);
    assert.equal((await rows(p)).find((r) => r.id === x.id).attempts, 0);
    await p.unroute('**/api/renew');
    await p.getByRole('button', { name: 'Check server session', exact: true }).click();
    await p
      .locator('[data-session-recovery]')
      .filter({ hasText: 'Server access renewed' })
      .waitFor();
    assert.equal(count(x.id), 0);
    results.renewalCsrfDenialIsBoundedAndExplicitRecoveryWorks = true;
    await c.close();
  }
  // Real full-session deletion requires login. A later same-owner renewed entry can resume Auth while preserving Pause and failed dirty save.
  {
    const { c, p } = await setup();
    const x = await queue(p, 'Dirty paused renewed owner'),
      before = (await rows(p)).find((r) => r.id === x.id);
    let renews = 0;
    p.on('request', (r) => {
      if (r.url().endsWith('/api/renew')) renews++;
    });
    revoke();
    await x.row
      .getByRole('button', { name: 'Send Dirty paused renewed owner', exact: true })
      .click();
    await state(x.row, 'auth');
    assert.equal(renews, 0);
    await p
      .getByLabel('Notes', { exact: true })
      .fill('Keep dirty quota text across verified renewed entry.');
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
    const warning = await global(p).innerText();
    await p.evaluate(async () => {
      const d = await (await fetch('/api/session')).json(),
        r = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': d.csrfToken },
          body: JSON.stringify({ username: 'Holmes', password: 'community-demo-2026' })
        });
      if (!r.ok) throw Error('Independent same-owner cookie login failed');
    });
    expire();
    await p.getByRole('button', { name: 'Check server session', exact: true }).click();
    await state(x.row, 'queued');
    await p
      .locator('[data-session-recovery]')
      .filter({ hasText: 'Server access renewed' })
      .waitFor();
    assert.equal(renews, 1);
    assert.equal(
      await p
        .getByLabel('Automatic sync while this app is open', { exact: true })
        .isChecked(),
      false
    );
    assert.equal(await global(p).innerText(), warning);
    assert.equal(
      await p.getByLabel('Notes', { exact: true }).inputValue(),
      'Keep dirty quota text across verified renewed entry.'
    );
    const after = (await rows(p)).find((r) => r.id === x.id);
    for (const key of ['ownerId', 'operationId', 'form', 'photos'])
      assert.deepEqual(after[key], before[key]);
    assert.equal(count(x.id), 0);
    await x.row
      .getByRole('button', { name: 'Send Dirty paused renewed owner', exact: true })
      .click();
    await state(x.row, 'sent');
    assert.equal(count(x.id), 1);
    const report = app.locals.db
        .prepare('SELECT id,form FROM reports WHERE operation_id=?')
        .get(x.id),
      bytes = app.locals.db
        .prepare('SELECT bytes FROM attachments WHERE report_id=?')
        .get(report.id).bytes;
    assert.equal(
      hash(bytes),
      hash(fs.readFileSync(root + '/tests/fixtures/entrance-light.png'))
    );
    assert.equal(JSON.parse(report.form).notes, before.form.notes);
    assert.equal(await global(p).innerText(), warning);
    await p.screenshot({
      path: out + '/revision3-dirty-paused-recovery-390.png',
      fullPage: true
    });
    results.fullRevocationThenVerifiedOwnerRenewalPreservesPausedQueueDirtyFailureAndOriginalReceipt =
      {
        renewals: renews,
        receipt: String(report.id),
        photoSHA256: hash(bytes),
        originalPayloadPreserved: true,
        dirtyWarningPreserved: true
      };
    await c.close();
  }
  // Separate views have separate promises; real concurrent renewals must safely retain two original operations.
  {
    const { c, p } = await setup();
    const a = await queue(p, 'Concurrent view first'),
      b = await queue(p, 'Concurrent view second'),
      q = await c.newPage();
    q.setDefaultTimeout(14000);
    await q.goto(origin);
    await q
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    expire();
    let total = 0;
    const gates = [];
    for (const page of [p, q])
      await page.route('**/api/renew', async (route) => {
        total++;
        await new Promise((r) => gates.push(r));
        await route.continue();
      });
    await p
      .locator(`[data-outbox-id="${a.id}"]`)
      .getByRole('button', { name: 'Send Concurrent view first', exact: true })
      .click();
    await q
      .locator(`[data-outbox-id="${b.id}"]`)
      .getByRole('button', { name: 'Send Concurrent view second', exact: true })
      .click();
    await wait(() => gates.length === 2);
    gates.forEach((r) => r());
    await state(a.row, 'sent');
    await state(b.row, 'sent');
    assert.equal(total, 2);
    assert.equal(count(a.id), 1);
    assert.equal(count(b.id), 1);
    results.concurrentViewsRenewSafelyWithoutDuplicateReports = {
      renewals: total,
      originalReports: 2
    };
    await c.close();
  }
  // A different view signs out while sendOne waits to renew. Releasing renewal cannot unlock or upload the locked workspace.
  {
    const { c, p } = await setup();
    const x = await queue(p, 'Locked during renewal'),
      before = (await rows(p)).find((r) => r.id === x.id);
    expire();
    let release;
    await p.route('**/api/renew', async (route) => {
      await new Promise((r) => (release = r));
      await route.continue();
    });
    await x.row
      .getByRole('button', { name: 'Send Locked during renewal', exact: true })
      .click();
    await wait(() => release);
    const q = await c.newPage();
    q.setDefaultTimeout(14000);
    await q.goto(origin);
    await q
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    await q.getByRole('button', { name: 'Sign out and lock', exact: true }).click();
    await q.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
    release();
    await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
    await sleep(350);
    const data = await rows(p),
      owner = data.find((r) => r.id === 'device-owner'),
      row = data.find((r) => r.id === x.id);
    assert(owner.locked);
    for (const key of ['ownerId', 'operationId', 'form', 'photos'])
      assert.deepEqual(row[key], before[key]);
    assert.equal(count(x.id), 0);
    assert.equal(await p.locator('[data-outbox-id]').count(), 0);
    const protectedStatus = await q.evaluate(async () => {
      const r = await fetch('/api/lookups');
      return r.status;
    });
    assert.equal(protectedStatus, 401);
    results.logoutDuringRenewalCannotUnlockOrUpload = {
      ownerLocked: true,
      protectedStatus,
      originalPayloadPreserved: true,
      serverReports: 0
    };
    await c.close();
  }
  fs.writeFileSync(out + '/results.json', JSON.stringify(results, null, 2) + '\n');
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser?.close();
  await new Promise((r) => server.close(r));
  app.locals.close();
  fs.rmSync(temp, { recursive: true, force: true });
}
