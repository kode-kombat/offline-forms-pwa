import fs from 'node:fs';
import path from 'node:path';

export function runtimeConfig(env = process.env, root = process.cwd()) {
  const production = env.NODE_ENV === 'production';
  const port = Number(env.PORT || 54260);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');
  const host = env.HOST || '127.0.0.1';
  const database = env.DATABASE_PATH || path.join(root, '.local/fieldnotes.sqlite3');
  const staticRoot =
    env.SERVE_WEB === '1'
      ? path.resolve(env.WEB_DIST || path.join(root, 'apps/react-web/dist'))
      : null;
  let origin = env.APP_ORIGIN;
  let secret = env.SESSION_SECRET;
  if (env.SESSION_SECRET_FILE) {
    const st = fs.statSync(env.SESSION_SECRET_FILE);
    if (!st.isFile() || st.mode & 0o077)
      throw Error('SESSION_SECRET_FILE must be a private mode0600 file.');
    secret = fs.readFileSync(env.SESSION_SECRET_FILE, 'utf8').trim();
  }
  if (production) {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw Error('APP_ORIGIN must be a canonical HTTPS origin.');
    }
    if (
      parsed.protocol !== 'https:' ||
      parsed.origin !== origin ||
      parsed.username ||
      parsed.password
    )
      throw Error('APP_ORIGIN must be a canonical HTTPS origin.');
    // Exercise: reject a missing production path instead of choosing the development default.
    if (!path.isAbsolute(database) || database === ':memory:')
      throw Error('Production DATABASE_PATH must be an absolute persistent file path.');
    if (!['127.0.0.1', '::1'].includes(host) || env.TRUST_PROXY !== 'loopback')
      throw Error(
        'This deployment recipe binds loopback and trusts only its local reverse proxy.'
      );
    if (env.SEED_DEMO === '1' || env.PWA_TEST_MODE === '1')
      throw Error('Demo accounts and test mode are forbidden in production mode.');
    if (!secret || secret.length < 32 || secret.startsWith('local-test'))
      throw Error(
        'Production requires a stable private SESSION_SECRET of at least32 characters.'
      );
    if (!staticRoot || !fs.existsSync(path.join(staticRoot, 'index.html')))
      throw Error('Build React and set SERVE_WEB=1 before starting this deployment.');
    fs.mkdirSync(path.dirname(database), { recursive: true, mode: 0o700 });
    if ((fs.statSync(path.dirname(database)).mode & 0o077) !== 0)
      throw Error('Use a dedicated private database directory with mode0700.');
  }
  return {
    production,
    port,
    host,
    database,
    origin,
    staticRoot,
    secret,
    trustProxy: env.TRUST_PROXY === 'loopback' ? 'loopback' : env.TRUST_PROXY === '1',
    demo: env.SEED_DEMO === '1',
    testMode: env.PWA_TEST_MODE === '1'
  };
}
