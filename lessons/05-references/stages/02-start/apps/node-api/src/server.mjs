import { createApp } from './app.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const local = path.join(root, '.local');
fs.mkdirSync(local, { recursive: true, mode: 0o700 });
const production = process.env.NODE_ENV === 'production';
const secretPath = path.join(local, 'session-secret');
if (!production && !fs.existsSync(secretPath))
  fs.writeFileSync(secretPath, randomBytes(48).toString('hex'), {
    mode: 0o600,
    flag: 'wx'
  });
const secret =
  process.env.SESSION_SECRET ||
  (!production ? fs.readFileSync(secretPath, 'utf8') : '');
const port = Number(process.env.PORT || 54260);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');
const app = createApp({
  database: process.env.DATABASE_PATH || path.join(local, 'fieldnotes.sqlite3'),
  secret,
  production,
  testMode: process.env.PWA_TEST_MODE === '1',
  demo: process.env.SEED_DEMO === '1',
  trustProxy: process.env.TRUST_PROXY === '1',
  origin: process.env.APP_ORIGIN,
  staticRoot:
    process.env.SERVE_WEB === '1'
      ? process.env.WEB_DIST || path.join(root, 'apps/react-web/dist')
      : null
});
const server = app.listen(port, process.env.HOST || '127.0.0.1', () =>
  console.log(`Fieldnotes Node API: http://127.0.0.1:${port}`)
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () =>
    server.close(() => {
      app.locals.close();
      process.exit(0);
    })
  );
