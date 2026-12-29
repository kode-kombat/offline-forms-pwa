import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runtimeConfig } from '../src/config.mjs';
import { createApp } from '../src/app.mjs';
import { openDatabase, createUser, authenticate } from '../src/database.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const script = (name) => path.join(root, 'apps/node-api/scripts', name);
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'node-deploy-test-'));
  fs.chmodSync(dir, 0o700);
  const web = path.join(dir, 'web');
  fs.mkdirSync(web);
  fs.writeFileSync(path.join(web, 'index.html'), 'safe public shell');
  const secret = path.join(dir, 'secret');
  fs.writeFileSync(secret, 'synthetic-private-test-secret-of-sufficient-length', {
    mode: 0o600
  });
  return {
    dir,
    secret,
    env: {
      NODE_ENV: 'production',
      APP_ORIGIN: 'https://fieldnotes.example',
      DATABASE_PATH: path.join(dir, 'db.sqlite3'),
      SESSION_SECRET_FILE: secret,
      TRUST_PROXY: 'loopback',
      SERVE_WEB: '1',
      WEB_DIST: web
    },
    close() {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}
test('production rejects incomplete, unsafe or nonpersistent runtime configuration before starting', () => {
  const f = fixture();
  try {
    const good = runtimeConfig(f.env, root);
    assert.equal(good.host, '127.0.0.1');
    assert.equal(good.trustProxy, 'loopback');
    assert.equal(good.demo, false);
    for (const change of [
      { APP_ORIGIN: '' },
      { APP_ORIGIN: 'http://fieldnotes.example' },
      { APP_ORIGIN: 'https://fieldnotes.example/' },
      { APP_ORIGIN: 'https://name:password@fieldnotes.example' },
      { DATABASE_PATH: '' },
      { DATABASE_PATH: ':memory:' },
      { DATABASE_PATH: 'relative.sqlite3' },
      { HOST: '0.0.0.0' },
      { TRUST_PROXY: '1' },
      { SEED_DEMO: '1' },
      { PWA_TEST_MODE: '1' },
      { SESSION_SECRET_FILE: '', SESSION_SECRET: 'short' },
      { SERVE_WEB: '0' }
    ])
      assert.throws(() => runtimeConfig({ ...f.env, ...change }, root));
    // A private temporary root avoids an incidental permission error masking this guard.
    assert.throws(() => runtimeConfig({ ...f.env, DATABASE_PATH: '' }, f.dir), /Production DATABASE_PATH/);
    fs.chmodSync(f.secret, 0o644);
    assert.throws(() => runtimeConfig(f.env, root), /private/);
  } finally {
    f.close();
  }
});
// node:http deliberately preserves the proxy fixture's canonical Host header.
function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, options, (res) => {
      const parts = [];
      res.on('data', (b) => parts.push(b));
      res.on('end', () =>
        resolve({
          status: res.statusCode,
          headers: {
            get: (name) => {
              const v = res.headers[name.toLowerCase()];
              return Array.isArray(v) ? v.join(', ') : v || null;
            }
          },
          json: async () => JSON.parse(Buffer.concat(parts))
        })
      );
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}
test('production proxy fixture requires canonical HTTPS and secure HttpOnly session plus origin and CSRF', async () => {
  const f = fixture();
  let app, server;
  try {
    app = createApp({
      ...runtimeConfig(f.env, root),
      secret: fs.readFileSync(f.secret, 'utf8')
    });
    createUser(app.locals.db, 'Learner', 'private-fixture-password-2026');
    server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    const base = 'http://127.0.0.1:' + server.address().port;
    const headers = { Host: 'fieldnotes.example', 'X-Forwarded-Proto': 'https' };
    assert.equal((await request(base + '/api/session')).status, 403);
    assert.equal(
      (
        await request(base + '/api/session', {
          headers: { ...headers, Host: 'wrong.example' }
        })
      ).status,
      403
    );
    let response = await request(base + '/api/session', { headers }),
      data = await response.json();
    const initial = response.headers.get('set-cookie');
    assert.match(initial, /HttpOnly/i);
    assert.match(initial, /Secure/i);
    assert.match(initial, /SameSite=Lax/i);
    const cookie = initial.split(';')[0];
    response = await request(base + '/api/login', {
      method: 'POST',
      headers: {
        ...headers,
        Cookie: cookie,
        Origin: 'https://unwanted.example',
        'Content-Type': 'application/json',
        'X-CSRF-Token': data.csrfToken
      },
      body: JSON.stringify({
        username: 'Learner',
        password: 'private-fixture-password-2026'
      })
    });
    assert.equal(response.status, 403);
    response = await request(base + '/api/login', {
      method: 'POST',
      headers: {
        ...headers,
        Cookie: cookie,
        Origin: 'https://fieldnotes.example',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        username: 'Learner',
        password: 'private-fixture-password-2026'
      })
    });
    assert.equal(response.status, 403);
    response = await request(base + '/api/login', {
      method: 'POST',
      headers: {
        ...headers,
        Cookie: cookie,
        Origin: 'https://fieldnotes.example',
        'Content-Type': 'application/json',
        'X-CSRF-Token': data.csrfToken
      },
      body: JSON.stringify({
        username: 'Learner',
        password: 'private-fixture-password-2026'
      })
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.name, 'Learner');
    assert.match(response.headers.get('set-cookie'), /Secure/i);
  } finally {
    if (server) await new Promise((r) => server.close(r));
    app?.locals.close();
    f.close();
  }
});
test('provisioning refuses replacement and online snapshot/restore preserves WAL records, photos, sessions and stable secret', () => {
  const f = fixture();
  let db;
  try {
    const password = path.join(f.dir, 'password');
    fs.writeFileSync(password, 'private-fixture-password-2026\n', { mode: 0o600 });
    let command = spawnSync(
      process.execPath,
      [script('create-user.mjs'), f.env.DATABASE_PATH, 'Learner', password],
      { encoding: 'utf8' }
    );
    assert.equal(command.status, 0, command.stderr);
    assert(!command.stdout.includes('private-fixture-password-2026'));
    command = spawnSync(
      process.execPath,
      [script('create-user.mjs'), f.env.DATABASE_PATH, 'Learner', password],
      { encoding: 'utf8' }
    );
    assert.notEqual(command.status, 0);
    db = openDatabase(f.env.DATABASE_PATH);
    assert.equal(
      authenticate(db, 'Learner', 'private-fixture-password-2026').name,
      'Learner'
    );
    db.prepare(
      'INSERT INTO reports(owner_id,operation_id,fingerprint,form,created_at) VALUES(?,?,?,?,?)'
    ).run(
      1,
      'original-operation',
      'fixture-fingerprint',
      JSON.stringify({ notes: 'original frozen note' }),
      new Date().toISOString()
    );
    const image = Buffer.from([137, 80, 78, 71, 1, 2, 3]);
    db.prepare(
      'INSERT INTO attachments(report_id,attachment_id,name,media_type,bytes) VALUES(?,?,?,?,?)'
    ).run(1, 'original-photo', 'photo.png', 'image/png', image);
    db.prepare('INSERT INTO sessions(id,data,expires) VALUES(?,?,?)').run(
      'existing-session',
      JSON.stringify({
        user: { id: '1', name: 'Learner' },
        accessUntil: Date.now() + 300000
      }),
      Date.now() + 86400000
    );
    const snapshot = path.join(f.dir, 'snapshot'),
      restored = path.join(f.dir, 'restored');
    command = spawnSync(
      process.execPath,
      [script('recovery.mjs'), 'backup', f.env.DATABASE_PATH, snapshot, f.secret],
      { encoding: 'utf8' }
    );
    assert.equal(command.status, 0, command.stderr);
    command = spawnSync(
      process.execPath,
      [script('recovery.mjs'), 'restore', snapshot, restored],
      { encoding: 'utf8' }
    );
    assert.equal(command.status, 0, command.stderr);
    const copy = openDatabase(path.join(restored, 'fieldnotes.sqlite3'));
    try {
      assert.equal(
        copy.prepare('SELECT form FROM reports').get().form,
        JSON.stringify({ notes: 'original frozen note' })
      );
      assert.deepEqual(
        copy.prepare('SELECT bytes FROM attachments').get().bytes,
        image
      );
      assert.equal(copy.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 1);
      assert.equal(
        authenticate(copy, 'Learner', 'private-fixture-password-2026').name,
        'Learner'
      );
    } finally {
      copy.close();
    }
    assert.equal(
      fs.readFileSync(path.join(restored, 'session-secret'), 'utf8'),
      fs.readFileSync(f.secret, 'utf8')
    );
    command = spawnSync(
      process.execPath,
      [script('recovery.mjs'), 'restore', snapshot, restored],
      { encoding: 'utf8' }
    );
    assert.notEqual(command.status, 0);
    assert.equal(
      fs.readFileSync(path.join(restored, 'session-secret'), 'utf8'),
      fs.readFileSync(f.secret, 'utf8')
    );
    fs.appendFileSync(path.join(snapshot, 'session-secret'), 'tampered');
    command = spawnSync(
      process.execPath,
      [script('recovery.mjs'), 'restore', snapshot, path.join(f.dir, 'rejected')],
      { encoding: 'utf8' }
    );
    assert.notEqual(command.status, 0);
    assert(!fs.existsSync(path.join(f.dir, 'rejected/fieldnotes.sqlite3')));
  } finally {
    db?.close();
    f.close();
  }
});
