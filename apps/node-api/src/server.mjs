import { createApp } from './app.mjs';
import { runtimeConfig } from './config.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
// New runtime databases, WAL files and local secrets must be private by default.
process.umask(0o077);
const config = runtimeConfig(process.env, root);
if (!config.production && !config.secret) {
  const local = path.join(root, '.local');
  fs.mkdirSync(local, { recursive: true, mode: 0o700 });
  const secretPath = path.join(local, 'session-secret');
  if (!fs.existsSync(secretPath))
    fs.writeFileSync(secretPath, randomBytes(48).toString('hex'), {
      mode: 0o600,
      flag: 'wx'
    });
  config.secret = fs.readFileSync(secretPath, 'utf8');
}
const app = createApp(config);
const server = app.listen(config.port, config.host, () =>
  console.log(
    `Fieldnotes Node API listening on ${config.host}:${config.port}; ${config.production ? 'HTTPS reverse-proxy mode' : 'local development'}`
  )
);
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    server.close(() => {
      app.locals.close();
      process.exit(0);
    });
    // A process supervisor can restart this process with the same data and secret.
    setTimeout(() => process.exit(1), 15000).unref();
  });
