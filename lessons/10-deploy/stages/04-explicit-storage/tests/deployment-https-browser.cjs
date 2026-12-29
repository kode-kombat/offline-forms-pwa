const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  crypto = require('node:crypto');
const { chromium } = require('playwright');
const { runHTTPSLab } = require('../scripts/https-lab.cjs');
runHTTPSLab(
  async ({
    root,
    lab,
    origin,
    password,
    secret,
    database,
    startNode,
    stopNode,
    proxyMode,
    signal,
    onCleanup
  }) => {
    const work = root,
      out = path.join(lab, 'proof');
    fs.mkdirSync(out);
    const proof = {
      scope:
        'Actual temporary trusted HTTPS and Node process/SQLite recovery; no certificate bypass or durable-host claim.',
      proxyMode,
      checks: []
    };
    let browser;
    const unregister = onCleanup(() => browser?.close());
    function recovery(args) {
      const r = cp.spawnSync(
        process.execPath,
        ['apps/node-api/scripts/recovery.mjs', ...args],
        { cwd: root, encoding: 'utf8' }
      );
      if (r.status !== 0) throw Error(r.stderr);
      return r.stdout.trim();
    }
    try {
      browser = await chromium.launch({ channel: 'chrome', headless: true });
      signal.throwIfAborted();
      const c = await browser.newContext({ viewport: { width: 390, height: 900 } }),
        p = await c.newPage();
      p.setDefaultTimeout(25000);
      const response = await p.goto(origin, {
        waitUntil: 'networkidle',
        timeout: 90000
      });
      if (response.status() !== 200)
        throw Error('Actual HTTPS app not200: ' + response.status());
      const tls = await response.securityDetails();
      if (!tls || !(await p.evaluate(() => isSecureContext)))
        throw Error('No actual trusted TLS/secure context.');
      proof.tls = { protocol: tls.protocol, issuer: tls.issuer, secureContext: true };
      if ((await p.locator('body').innerText()).includes('community-demo-2026'))
        throw Error('Public build exposed localhost shared credentials.');
      await p.getByLabel('Username', { exact: true }).fill('Learner');
      await p
        .getByLabel('Password', { exact: true })
        .fill(fs.readFileSync(lab + '/password', 'utf8').trim());
      await p.getByRole('button', { name: 'Sign in', exact: true }).click();
      await p
        .getByRole('heading', { name: 'Server session checked: Learner', exact: true })
        .waitFor();
      const cookie = (await c.cookies()).find((x) => x.name === 'fieldnotes.sid');
      if (!cookie?.secure || !cookie.httpOnly || cookie.sameSite !== 'Lax')
        throw Error('Expected secure HttpOnly session not present.');
      proof.checks.push({
        realHttpsLogin: true,
        secureHttpOnlyCookie: true,
        noSharedDemoPassword: true
      });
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
      await p.getByLabel('Title', { exact: true }).fill('Actual HTTPS entrance report');
      await p.getByLabel('Location', { exact: true }).selectOption('hall');
      await p.getByLabel('Room', { exact: true }).selectOption('Kitchen');
      await p.getByLabel('Category', { exact: true }).selectOption('Lighting');
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Original HTTPS report note and original image.');
      const image = work + '/tests/fixtures/entrance-light.png';
      await p.getByLabel('Add photos', { exact: true }).setInputFiles(image);
      await p.locator('.photo img').waitFor();
      await c.setOffline(true);
      await p
        .getByRole('button', { name: 'Queue immutable snapshot', exact: true })
        .click();
      const row = p
        .locator('[data-outbox-id]')
        .filter({ hasText: 'Actual HTTPS entrance report' });
      await row
        .locator('[data-delivery-status]')
        .filter({ hasText: 'queued ·' })
        .waitFor();
      const id = await row.getAttribute('data-outbox-id');
      await p.getByLabel('Title', { exact: true }).fill('Separate saved HTTPS draft');
      await p
        .getByLabel('Notes', { exact: true })
        .fill('Separate notes retained across offline reload and Node restart.');
      await p.getByRole('button', { name: 'Save draft', exact: true }).click();
      await p
        .locator('.save-state')
        .filter({ hasText: 'Saved on this device' })
        .waitFor();
      await p.reload();
      await p
        .getByRole('heading', { name: 'Saved local workspace: Learner', exact: true })
        .waitFor();
      await row
        .locator('[data-delivery-status]')
        .filter({ hasText: 'queued ·' })
        .waitFor();
      if (
        (await p.getByLabel('Notes', { exact: true }).inputValue()) !==
        'Separate notes retained across offline reload and Node restart.'
      )
        throw Error('Offline reload lost separate text.');
      await row.scrollIntoViewIfNeeded();
      await p.screenshot({ path: out + '/actual-https-offline-390.png' });
      proof.checks.push({
        actualOfflineReload: true,
        originalOperation: id,
        photoCount: 1,
        separateSavedNotesPreserved: true
      });
      await c.setOffline(false);
      await row
        .locator('[data-delivery-status]')
        .filter({ hasText: 'sent ·' })
        .waitFor({ timeout: 60000 });
      await row.scrollIntoViewIfNeeded();
      await p.screenshot({ path: out + '/actual-https-receipt-390.png' });
      proof.checks.push({ reconnectedAutomaticOriginalReceipt: true });
      const snapshot = lab + '/snapshot',
        restored = lab + '/restored';
      proof.backup = recovery(['backup', database, snapshot, secret]);
      await stopNode();
      await startNode(database, secret);
      await p.reload();
      await p
        .getByRole('heading', { name: 'Server session checked: Learner', exact: true })
        .waitFor();
      await row
        .locator('[data-delivery-status]')
        .filter({ hasText: 'sent ·' })
        .waitFor();
      proof.checks.push({
        realNodeProcessRestart: true,
        existingCookieStillAuthenticated: true,
        originalReceiptRetained: true
      });
      await stopNode();
      proof.restore = recovery(['restore', snapshot, restored]);
      await startNode(restored + '/fieldnotes.sqlite3', restored + '/session-secret');
      await p.reload();
      await p
        .getByRole('heading', { name: 'Server session checked: Learner', exact: true })
        .waitFor();
      await row
        .locator('[data-delivery-status]')
        .filter({ hasText: 'sent ·' })
        .waitFor();
      const actual = await p.evaluate(async () => {
        const r = await fetch('/api/submissions');
        return { status: r.status, data: await r.json() };
      });
      if (actual.status !== 200)
        throw Error('Restored protected report list unavailable.');
      const requireFromWork = require('node:module').createRequire(
          work + '/package.json'
        ),
        Database = requireFromWork('better-sqlite3'),
        db = new Database(restored + '/fieldnotes.sqlite3', { readonly: true });
      let totals;
      try {
        totals = {
          reports: db.prepare('SELECT COUNT(*) AS n FROM reports').get().n,
          users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
          operation: db.prepare('SELECT operation_id FROM reports').get().operation_id
        };
        const bytes = db.prepare('SELECT bytes FROM attachments').get().bytes;
        const hash = (x) => crypto.createHash('sha256').update(x).digest('hex');
        if (
          hash(bytes) !== hash(fs.readFileSync(image)) ||
          totals.reports !== 1 ||
          totals.users !== 1 ||
          totals.operation !== id
        )
          throw Error('Restored original rows/image differ.');
        proof.originalImageSha256 = hash(bytes);
      } finally {
        db.close();
      }
      if (
        (await p.getByLabel('Notes', { exact: true }).inputValue()) !==
        'Separate notes retained across offline reload and Node restart.'
      )
        throw Error('Restore lost separate local Notes.');
      proof.checks.push({
        actualFreshDirectoryRecovery: true,
        sameSessionCookieAuthenticated: true,
        serverOriginalImageAndReport: true,
        totals,
        separateLocalNotes: true
      });
      await p.setViewportSize({ width: 1440, height: 900 });
      await p
        .getByRole('heading', { name: 'Server session checked: Learner', exact: true })
        .scrollIntoViewIfNeeded();
      await p.screenshot({ path: out + '/actual-restored-1440.png' });
      if (
        !(await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1
        ))
      )
        throw Error('Actual desktop overflow.');
      proof.complete = true;
      console.log(
        'Actual trusted HTTPS, secure login, offline photo/reload/reconnect, Node restart and fresh-directory database+secret recovery PASS.'
      );
    } finally {
      fs.writeFileSync(out + '/results.json', JSON.stringify(proof, null, 2) + '\n');
      await browser?.close();
      unregister();
    }
  }
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
