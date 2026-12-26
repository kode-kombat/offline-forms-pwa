const { chromium } = require('playwright');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'),
  delay = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (value, message) => {
  if (!value) throw Error(message);
};
async function availablePort() {
  const server = net.createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  await new Promise((r) => server.close(r));
  return port;
}
async function until(fn, label) {
  for (let i = 0; i < 100; i++) {
    if (await fn()) return;
    await delay(100);
  }
  throw Error(label);
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fieldnotes-shell-')),
    port = await availablePort(),
    origin = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['apps/node-api/src/server.mjs'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_PATH: path.join(tmp, 'fixture.sqlite3'),
      SEED_DEMO: '1',
      SERVE_WEB: '1'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = '';
  server.stdout.on('data', (x) => (log += x));
  server.stderr.on('data', (x) => (log += x));
  let browser;
  const results = [];
  try {
    await until(async () => {
      try {
        return (await fetch(origin + '/api/health')).ok;
      } catch {
        return false;
      }
    }, 'Server did not start: ' + log);
    browser = await chromium.launch({
      channel: process.env.PWA_BROWSER || 'chrome',
      headless: true
    });
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } }),
        page = await context.newPage();
      await page.goto(origin);
      await page
        .getByText('Ready for offline reopening on this device.', { exact: true })
        .waitFor();
      const manifest = await page.evaluate(
        async () => await (await fetch('/manifest.webmanifest')).json()
      );
      assert(
        manifest.display === 'standalone' && manifest.start_url === '/',
        'Install manifest incomplete'
      );
      for (const size of [192, 512]) {
        const dimensions = await page.evaluate(async (size) => {
          const im = new Image();
          im.src = `/icon-${size}.png`;
          await im.decode();
          return [im.naturalWidth, im.naturalHeight];
        }, size);
        assert(
          dimensions[0] === size && dimensions[1] === size,
          'Incorrect install icon'
        );
      }
      await page.getByLabel('Username', { exact: true }).fill('Holmes');
      await page.getByLabel('Password', { exact: true }).fill('community-demo-2026');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page
        .getByRole('heading', { name: 'Server session checked: Holmes' })
        .waitFor();
      await context.setOffline(true);
      await page.reload();
      await page
        .getByRole('heading', { name: 'Prepare form choices for offline work.', exact: true })
        .waitFor();
      await page
        .getByText(
          'Could not reach the server. Local save status is shown separately.',
          { exact: false }
        )
        .waitFor();
      assert(
        !(await page
          .getByRole('heading', { name: 'Server session checked: Holmes' })
          .count()),
        'Offline shell falsely authenticated'
      );
      const api = await page.evaluate(async () => {
        try {
          await fetch('/api/session');
          return 'cached-response';
        } catch {
          return 'network-failed';
        }
      });
      assert(api === 'network-failed', 'Private API served from offline cache');
      const cacheUrls = await page.evaluate(async () => {
        const names = await caches.keys();
        return (
          await Promise.all(
            names.map(async (n) =>
              (await (await caches.open(n)).keys()).map((r) => r.url)
            )
          )
        ).flat();
      });
      assert(
        !cacheUrls.some(
          (u) =>
            new URL(u).pathname === '/api' || new URL(u).pathname.startsWith('/api/')
        ),
        'API data in shell cache'
      );
      await fs.promises.mkdir(path.join(root, '.local/shell-proof'), {
        recursive: true
      });
      await page.screenshot({
        path: path.join(root, `.local/shell-proof/offline-${width}.png`)
      });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1
        ),
        'Horizontal page overflow'
      );
      await context.setOffline(false);
      await page
        .getByRole('button', { name: 'Check server session', exact: true })
        .click();
      await page
        .getByRole('heading', { name: 'Server session checked: Holmes' })
        .waitFor();
      await page
        .getByRole('button', { name: 'Sign out and lock', exact: true })
        .click();
      await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
      const protectedStatus = await page.evaluate(
        async () => (await fetch('/api/lookups', { cache: 'no-store' })).status
      );
      assert(
        protectedStatus === 401,
        'Server still permits protected requests after sign-out'
      );
      results.push({
        width,
        manifestAndIcons: true,
        offlineReload: true,
        offlineIdentityNotTrusted: true,
        apiNetworkOnly: true,
        reconnectRestoresServerSession: true,
        logout401: true,
        noPageOverflow: true
      });
      await context.close();
    }
    const context = await browser.newContext(),
      first = await context.newPage();
    await first.goto(origin);
    await first
      .getByText('Ready for offline reopening on this device.', { exact: true })
      .waitFor();
    const before = await first.evaluate(() => caches.keys());
    const second = await context.newPage();
    await second.goto(origin);
    await second
      .getByText('Ready for offline reopening on this device.', { exact: true })
      .waitFor();
    const build = spawnSync('npm', ['run', 'build'], {
      cwd: root,
      env: { ...process.env, SHELL_VERSION: 'update-proof' },
      encoding: 'utf8'
    });
    assert(build.status === 0, 'Update build failed ' + build.stderr);
    await first.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration()).update();
    });
    await until(
      () =>
        first.evaluate(async () =>
          Boolean((await navigator.serviceWorker.getRegistration()).waiting)
        ),
      'Update did not wait for existing tabs'
    );
    await context.setOffline(true);
    await first.reload();
    await first
      .getByRole('heading', { name: 'Prepare form choices for offline work.', exact: true })
      .waitFor();
    await context.setOffline(false);
    await first.close();
    await second.close();
    const third = await context.newPage();
    await third.goto(origin);
    await third
      .getByText('Ready for offline reopening on this device.', { exact: true })
      .waitFor();
    await until(
      () =>
        third.evaluate(async () => {
          const reg = await navigator.serviceWorker.getRegistration();
          return (
            !reg.waiting &&
            (await caches.keys()).filter((k) => k.startsWith('fieldnotes-shell-'))
              .length === 1
          );
        }),
      'Old shell cache not cleaned after clients close'
    );
    const after = await third.evaluate(() => caches.keys());
    assert(!after.includes(before[0]), 'Old build still active after safe activation');
    results.push({
      updateWaitsForBothTabs: true,
      oldBuildReopensOfflineWhileUpdateWaits: true,
      newBuildActivatesAfterTabsClose: true,
      oldCacheRemoved: true
    });
    await context.close();
    const broken = await browser.newContext(),
      icon = path.join(root, 'apps/react-web/dist/icon-512.png'),
      saved = fs.readFileSync(icon);
    const failedPage = await broken.newPage();
    try {
      fs.unlinkSync(icon);
      assert(
        (await fetch(origin + '/icon-512.png')).status === 404,
        'Missing install icon must return404, never the HTML shell'
      );
      await failedPage.goto(origin);
      await failedPage
        .getByText('Offline setup failed. Keep a connection, reload and try again.', {
          exact: true
        })
        .waitFor();
      results.push({ missingShellAssetReportsSetupFailure: true });
    } finally {
      fs.writeFileSync(icon, saved);
    }
    try {
      await failedPage.reload();
      await failedPage
        .getByText('Ready for offline reopening on this device.', { exact: true })
        .waitFor();
      await broken.setOffline(true);
      await failedPage.reload();
      await failedPage
        .getByRole('heading', { name: 'Prepare form choices for offline work.', exact: true })
        .waitFor();
      results.push({
        restoredAssetRetryPreparesSuccessfully: true,
        recoveredShellReopensOffline: true
      });
    } finally {
      await broken.close();
    }
    fs.writeFileSync(
      path.join(root, '.local/shell-proof/results.json'),
      JSON.stringify(
        {
          scope:
            'Actual isolated Chrome built-app checks; not physical-phone installation or Safari certification',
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
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
