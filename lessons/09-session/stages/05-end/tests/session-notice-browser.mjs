import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
// Regression probes originally authored by the independent Part09 reviewer.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  out = path.join(root, '.local/session-notice-proof'),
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
  {
    const { c, p } = await setup();
    const x = await queue(p, 'Fresh login banner');
    expire();
    await p.route('**/api/renew', (r) =>
      r.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'auth', message: 'Independent revocation during renewal' }
        })
      })
    );
    await x.row
      .getByRole('button', { name: 'Send Fresh login banner', exact: true })
      .click();
    await state(x.row, 'auth');
    await p
      .locator('[data-session-recovery]')
      .filter({ hasText: 'Access could not renew' })
      .waitFor();
    await p.unroute('**/api/renew');
    await p.getByLabel('Username', { exact: true }).fill('Holmes');
    await p.getByLabel('Password', { exact: true }).fill('community-demo-2026');
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    await p
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    await state(x.row, 'queued');
    assert(
      !/Access could not renew/.test(
        await p.locator('[data-session-recovery]').innerText()
      )
    );
    results.successfulLoginResolvesRenewalFailureBanner = {
      banner: await p.locator('[data-session-recovery]').innerText(),
      workspace: await p
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .innerText(),
      globalNotice: await global(p).innerText(),
      rowStatus: (await rows(p)).find((r) => r.id === x.id).status
    };
    await p.screenshot({
      path: out + '/revision3-renewal-after-login-390.png',
      fullPage: true
    });
    await c.close();
  }
  {
    const { c, p } = await setup();
    const x = await queue(p, 'Other view verified auth');
    revoke();
    await x.row
      .getByRole('button', { name: 'Send Other view verified auth', exact: true })
      .click();
    await state(x.row, 'auth');
    const before = await global(p).innerText();
    const q = await c.newPage();
    q.setDefaultTimeout(14000);
    await q.goto(origin);
    await q.getByLabel('Username', { exact: true }).fill('Holmes');
    await q.getByLabel('Password', { exact: true }).fill('community-demo-2026');
    await q.getByRole('button', { name: 'Sign in', exact: true }).click();
    await q
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    await state(x.row, 'queued');
    await p.getByRole('button', { name: 'Check server session', exact: true }).click();
    await p
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    await sleep(100);
    assert.notEqual(await global(p).innerText(), before);
    assert.match(await global(p).innerText(), /Original server account verified/);
    results.verifiedOriginalOwnerEntryResolvesSameRowAuthHint = {
      before,
      after: await global(p).innerText(),
      workspace: await p
        .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
        .innerText(),
      rowStatus: (await rows(p)).find((r) => r.id === x.id).status,
      paused: !(await p
        .getByLabel('Automatic sync while this app is open', { exact: true })
        .isChecked())
    };
    await p.screenshot({
      path: out + '/revision3-row-auth-after-verified-entry-390.png',
      fullPage: true
    });
    await c.close();
  }

  // A peer's committed failure must retain its auth code when replacing a previous lease-wait hint.
  {
    const { c, p } = await setup();
    const x = await queue(p, 'Peer failed auth guidance');
    let release,
      posts = 0;
    await p.route('**/api/submissions', async (route) => {
      if (++posts === 1) await new Promise((r) => (release = r));
      await route.continue();
    });
    await x.row
      .getByRole('button', { name: 'Send Peer failed auth guidance', exact: true })
      .click();
    await wait(() => release);
    const q = await c.newPage();
    q.setDefaultTimeout(14000);
    await q.goto(origin);
    await q
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    const qr = q.locator(`[data-outbox-id="${x.id}"]`);
    await qr
      .getByRole('button', { name: 'Send Peer failed auth guidance', exact: true })
      .click();
    await global(q).filter({ hasText: 'Another view is sending' }).waitFor();
    revoke();
    release();
    await state(x.row, 'auth');
    await global(q).filter({ hasText: 'Sign in before accessing' }).waitFor();
    const before = await global(q).innerText();
    await p.getByLabel('Username', { exact: true }).fill('Holmes');
    await p.getByLabel('Password', { exact: true }).fill('community-demo-2026');
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    await p
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    await state(qr, 'queued');
    await q.getByRole('button', { name: 'Check server session', exact: true }).click();
    await q
      .getByRole('heading', { name: 'Server session checked: Holmes', exact: true })
      .waitFor();
    await sleep(150);
    assert.notEqual(await global(q).innerText(), before);
    assert.match(await global(q).innerText(), /Original server account verified/);
    assert.equal((await rows(q)).find((r) => r.id === x.id).status, 'queued');
    assert.equal(
      await q
        .getByLabel('Automatic sync while this app is open', { exact: true })
        .isChecked(),
      false
    );
    results.peerAuthCodeRecovery = {
      before,
      after: await global(q).innerText(),
      rowStatus: (await rows(q)).find((r) => r.id === x.id).status,
      paused: !(await q
        .getByLabel('Automatic sync while this app is open', { exact: true })
        .isChecked())
    };
    await q.screenshot({
      path: out + '/revision3-peer-auth-guidance-390.png',
      fullPage: true
    });
    await c.close();
  }
  // Resolving an auth snapshot must not erase another blocked snapshot's validation warning.
  {
    const { c, p } = await setup();
    const a = await queue(p, 'Recovery owner A'),
      b = await queue(p, 'Unrelated validation B');
    revoke();
    await a.row
      .getByRole('button', { name: 'Send Recovery owner A', exact: true })
      .click();
    await state(a.row, 'auth');
    await p.evaluate(async () => {
      const d = await (await fetch('/api/session')).json();
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': d.csrfToken },
        body: JSON.stringify({ username: 'Holmes', password: 'community-demo-2026' })
      });
      if (!r.ok) throw Error('Independent original cookie login failed');
    });
    await p.route('**/api/submissions', (r) =>
      r.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          error: {
            code: 'validation',
            message: 'Independent other-row validation must remain'
          }
        })
      })
    );
    await b.row
      .getByRole('button', { name: 'Send Unrelated validation B', exact: true })
      .click();
    await state(b.row, 'blocked');
    const before = await global(p).innerText();
    await p.getByRole('button', { name: 'Check server session', exact: true }).click();
    await state(a.row, 'queued');
    assert.equal(await global(p).innerText(), before);
    assert.equal((await rows(p)).find((r) => r.id === b.id).status, 'blocked');
    results.otherRowValidationWarningPreserved = true;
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
