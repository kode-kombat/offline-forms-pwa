// Explicit temporary public HTTPS development lab; never a durable production host.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const net = require('node:net');
const crypto = require('node:crypto');
const dns = require('node:dns/promises');
const { setTimeout: delay } = require('node:timers/promises');
const root = path.resolve(__dirname, '..');
const exited = (child) =>
  !child || child.exitCode !== null || child.signalCode !== null;

async function runHTTPSLab(check) {
  const existingOrigin = process.env.HTTPS_LAB_ORIGIN;
  if (existingOrigin) {
    const u = new URL(existingOrigin);
    if (
      u.protocol !== 'https:' ||
      u.origin !== existingOrigin ||
      u.username ||
      u.password
    )
      throw Error('HTTPS_LAB_ORIGIN must be a canonical HTTPS origin.');
    if (!process.env.HTTPS_LAB_PORT)
      throw Error('An existing proxy needs explicit HTTPS_LAB_PORT.');
  }
  const requestedPort = Number(process.env.HTTPS_LAB_PORT || 0);
  if (
    !Number.isInteger(requestedPort) ||
    requestedPort < 0 ||
    requestedPort > 65535 ||
    (existingOrigin && requestedPort === 0)
  )
    throw Error('Invalid HTTPS_LAB_PORT.');
  const binary = process.env.CLOUDFLARED_BINARY || 'cloudflared';
  if (
    !existingOrigin &&
    cp.spawnSync(binary, ['--version'], { encoding: 'utf8' }).status !== 0
  )
    throw Error(
      'Install the official cloudflared CLI first. No account login or paid service is used.'
    );
  const parent = path.join(root, '.local');
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  const lab = fs.mkdtempSync(path.join(parent, 'https-lab-'));
  fs.chmodSync(lab, 0o700);
  const data = path.join(lab, 'data');
  fs.mkdirSync(data, { mode: 0o700 });
  const password = path.join(lab, 'password'),
    secret = path.join(lab, 'session-secret');
  for (const [name, bytes] of [
    [password, 32],
    [secret, 48]
  ])
    fs.writeFileSync(name, crypto.randomBytes(bytes).toString('base64url') + '\n', {
      flag: 'wx',
      mode: 0o600
    });
  const provision = cp.spawnSync(
    process.execPath,
    [
      'apps/node-api/scripts/create-user.mjs',
      path.join(data, 'fieldnotes.sqlite3'),
      'Learner',
      password
    ],
    { cwd: root, encoding: 'utf8' }
  );
  if (provision.status !== 0) throw Error(provision.stderr);
  const port = await new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.once('error', reject);
    socket.listen(requestedPort, '127.0.0.1', () => {
      const n = socket.address().port;
      socket.close(() => resolve(n));
    });
  });
  let tunnel,
    server,
    origin = existingOrigin,
    closePromise;
  const cancellation = new AbortController(),
    resolver = new dns.Resolver(),
    cleanups = new Set();
  const log = fs.openSync(path.join(lab, 'node.log'), 'a', 0o600);
  const checkRunning = () => cancellation.signal.throwIfAborted();
  const wait = (ms) => delay(ms, undefined, { signal: cancellation.signal });
  const onCleanup = (fn) => {
    cleanups.add(fn);
    return () => cleanups.delete(fn);
  };
  const interrupt = (signal) => {
    const error = Object.assign(Error('HTTPS lab stopped by ' + signal + '.'), {
      code: 'LAB_CANCELLED',
      exitCode: signal === 'SIGINT' ? 130 : 143
    });
    cancellation.abort(error);
    resolver.cancel();
  };
  const sigint = () => interrupt('SIGINT'),
    sigterm = () => interrupt('SIGTERM');
  // These handlers cover tunnel startup, DNS/health waiting AND callback checks.
  process.on('SIGINT', sigint);
  process.on('SIGTERM', sigterm);
  const stopped = new Promise((_, reject) =>
    cancellation.signal.addEventListener(
      'abort',
      () => reject(cancellation.signal.reason),
      { once: true }
    )
  );
  async function stopChild(child) {
    if (exited(child)) return;
    child.kill('SIGTERM');
    for (let i = 0; i < 165 && !exited(child); i++) await delay(100);
    if (!exited(child)) {
      child.kill('SIGKILL');
      for (let i = 0; i < 30 && !exited(child); i++) await delay(100);
    }
    if (!exited(child)) throw Error('Owned child process did not stop.');
  }
  async function stopNode() {
    await stopChild(server);
  }
  async function startNode(
    database = path.join(data, 'fieldnotes.sqlite3'),
    secretFile = secret
  ) {
    checkRunning();
    if (!exited(server))
      throw Error('Stop the owned Node process before starting its replacement.');
    const env = {
      ...process.env,
      NODE_ENV: 'production',
      APP_ORIGIN: origin,
      DATABASE_PATH: database,
      SESSION_SECRET_FILE: secretFile,
      SERVE_WEB: '1',
      TRUST_PROXY: 'loopback',
      HOST: '127.0.0.1',
      PORT: String(port)
    };
    for (const key of ['SEED_DEMO', 'PWA_TEST_MODE', 'SESSION_SECRET']) delete env[key];
    server = cp.spawn(process.execPath, ['apps/node-api/src/server.mjs'], {
      cwd: root,
      env,
      stdio: ['ignore', log, log]
    });
    let launchError;
    server.once('error', (error) => {
      launchError = error;
    });
    for (let i = 0; i < 200; i++) {
      checkRunning();
      if (launchError) throw launchError;
      if (exited(server))
        throw Error('Owned Node startup failed; inspect private node.log.');
      try {
        const response = await fetch('http://127.0.0.1:' + port + '/api/health', {
          signal: AbortSignal.any([cancellation.signal, AbortSignal.timeout(1000)])
        });
        await response.arrayBuffer();
        if (response.ok) return;
      } catch {
        checkRunning();
      }
      await wait(100);
    }
    throw Error('Owned Node health timeout.');
  }
  function close() {
    if (!closePromise)
      closePromise = (async () => {
        resolver.cancel();
        const failures = [];
        for (const cleanup of cleanups)
          try {
            await cleanup();
          } catch (error) {
            failures.push(error);
          }
        try {
          await stopNode();
        } catch (error) {
          failures.push(error);
        }
        try {
          await stopChild(tunnel);
        } catch (error) {
          failures.push(error);
        }
        fs.closeSync(log);
        if (failures.length)
          throw new AggregateError(failures, 'Owned HTTPS lab cleanup failed.');
      })();
    return closePromise;
  }
  async function run() {
    if (!existingOrigin) {
      tunnel = cp.spawn(
        binary,
        [
          'tunnel',
          '--config',
          os.devNull,
          '--url',
          'http://127.0.0.1:' + port,
          '--no-autoupdate'
        ],
        { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] }
      );
      let tail = '',
        launchError;
      const stream = (chunk) => {
        fs.appendFileSync(path.join(lab, 'tunnel.log'), chunk, { mode: 0o600 });
        tail = (tail + chunk.toString()).slice(-65536);
        const urls = tail.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g);
        if (urls) origin = urls.at(-1);
      };
      tunnel.stdout.on('data', stream);
      tunnel.stderr.on('data', stream);
      tunnel.once('error', (error) => {
        launchError = error;
      });
      for (let i = 0; i < 600 && !origin; i++) {
        checkRunning();
        if (launchError) throw launchError;
        if (exited(tunnel))
          throw Error('Temporary tunnel exited; inspect private tunnel.log.');
        await wait(100);
      }
      if (!origin) throw Error('Temporary tunnel did not assign a hostname.');
    }
    await startNode();
    const deadline = Date.now() + 90000;
    let dnsReady = false,
      reachable = false;
    // Query configured DNS before OS/Chromium can cache a just-allocated NXDOMAIN.
    while (Date.now() < deadline) {
      checkRunning();
      try {
        if ((await resolver.resolve4(new URL(origin).hostname)).length) {
          dnsReady = true;
          break;
        }
      } catch {
        checkRunning();
      }
      await wait(1000);
    }
    if (!dnsReady) throw Error('Temporary hostname DNS records did not become ready.');
    while (Date.now() < deadline) {
      checkRunning();
      if (tunnel && exited(tunnel))
        throw Error('Temporary tunnel stopped before HTTPS became reachable.');
      try {
        const response = await fetch(origin + '/api/health', {
          signal: AbortSignal.any([cancellation.signal, AbortSignal.timeout(5000)])
        });
        await response.arrayBuffer();
        if (response.ok) {
          reachable = true;
          break;
        }
      } catch {
        checkRunning();
      }
      await wait(1000);
    }
    if (!reachable)
      throw Error(
        'Temporary HTTPS DNS/edge readiness timed out; inspect private tunnel.log.'
      );
    const context = {
      root,
      lab,
      origin,
      port,
      password,
      secret,
      proxyMode: existingOrigin
        ? 'existing HTTPS proxy left running'
        : 'owned temporary tunnel',
      database: path.join(data, 'fieldnotes.sqlite3'),
      startNode,
      stopNode,
      signal: cancellation.signal,
      onCleanup
    };
    fs.writeFileSync(
      path.join(lab, 'origin.json'),
      JSON.stringify(
        {
          origin,
          scope:
            'Temporary test origin; local browser storage belongs to this hostname.'
        },
        null,
        2
      ) + '\n',
      { mode: 0o600 }
    );
    if (check) await check(context);
    else {
      console.log('TEMPORARY HTTPS DEVELOPMENT LAB: ' + origin);
      console.log(
        'Synthetic account: Learner. Unique password is in ' +
          password +
          ' (keep private).'
      );
      console.log(
        'Ctrl+C stops only owned processes; an existing external proxy is left running. Use a stable origin before collecting real work.'
      );
      await new Promise((resolve) => {
        tunnel?.once('exit', resolve);
        server.once('exit', resolve);
      });
    }
  }
  try {
    await Promise.race([run(), stopped]);
  } finally {
    try {
      await close();
    } finally {
      process.removeListener('SIGINT', sigint);
      process.removeListener('SIGTERM', sigterm);
    }
  }
  return { lab, origin };
}
module.exports = { runHTTPSLab };
if (require.main === module)
  runHTTPSLab().catch((error) => {
    console.error(error.message);
    process.exitCode = error.exitCode || 1;
  });
