import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.mjs';
const secret = 'isolated-auth-test-secret-do-not-use-for-deployment';
async function fixture(fn, options = {}) {
  const app = createApp({ secret, demo: true, ...options }),
    server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  let cookie = '',
    token = '';
  const client = {
    get cookie() {
      return cookie;
    },
    set cookie(value) {
      cookie = value;
    },
    async call(route, body, extra = {}) {
      const response = await fetch(
        `http://127.0.0.1:${server.address().port}/api/` + route,
        {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(body === undefined
              ? {}
              : { 'Content-Type': 'application/json', 'X-CSRF-Token': token }),
            ...extra
          },
          body: body === undefined ? undefined : JSON.stringify(body)
        }
      );
      for (const value of response.headers.getSetCookie())
        if (value.startsWith('fieldnotes.sid=')) cookie = value.split(';')[0];
      const data = await response.json();
      if (data.csrfToken) token = data.csrfToken;
      return { status: response.status, data, headers: response.headers };
    },
    async login() {
      await this.call('session');
      return this.call('login', {
        username: 'Holmes',
        password: 'community-demo-2026'
      });
    }
  };
  try {
    await fn(client);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    app.locals.close();
  }
}
test('login authenticates, regenerates session and sets browser cookie attributes', () =>
  fixture(async (client) => {
    assert.equal((await client.call('session')).data.user, null);
    const anonymous = client.cookie;
    assert.equal((await client.call('lookups')).status, 401);
    const signed = await client.login();
    assert.equal(signed.status, 200);
    assert.equal(signed.data.user.name, 'Holmes');
    assert.notEqual(client.cookie, anonymous);
    assert.match(signed.headers.get('set-cookie'), /HttpOnly/);
    assert.match(signed.headers.get('set-cookie'), /SameSite=Lax/);
    assert.equal((await client.call('lookups')).status, 200);
    assert.equal((await client.call('session')).data.user.name, 'Holmes');
  }));
test('bad password, invalid CSRF and different-site POST cannot establish identity', () =>
  fixture(async (client) => {
    await client.call('session');
    assert.equal(
      (await client.call('login', { username: 'Holmes', password: 'incorrect' }))
        .status,
      401
    );
    assert.equal(
      (
        await client.call(
          'login',
          { username: 'Holmes', password: 'community-demo-2026' },
          { 'X-CSRF-Token': 'invalid' }
        )
      ).status,
      403
    );
    assert.equal(
      (
        await client.call(
          'login',
          { username: 'Holmes', password: 'community-demo-2026' },
          { Origin: 'https://different.example' }
        )
      ).status,
      403
    );
    assert.equal((await client.call('session')).data.user, null);
  }));
test('logout removes server authority independently of a browser display name', () =>
  fixture(async (client) => {
    await client.login();
    assert.equal((await client.call('logout', {})).status, 200);
    assert.equal((await client.call('session')).data.user, null);
    assert.equal((await client.call('lookups')).status, 401);
  }));
test('session persists across application restart with the same SQLite file and secret', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fieldnotes-auth-end-')),
    database = path.join(folder, 'test.sqlite3');
  let cookie;
  try {
    await fixture(
      async (client) => {
        await client.login();
        cookie = client.cookie;
      },
      { database }
    );
    await fixture(
      async (client) => {
        client.cookie = cookie;
        assert.equal((await client.call('session')).data.user.name, 'Holmes');
        assert.equal((await client.call('lookups')).status, 200);
      },
      { database }
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
test('private responses are uncached and unsupported methods fail', () =>
  fixture(async (client) => {
    assert.equal(
      (await client.call('session')).headers.get('cache-control'),
      'no-store'
    );
    assert.equal((await client.call('lookups', {})).status, 405);
    assert.equal((await client.call('not-present')).status, 404);
  }));

test('expired short access requires real cookie-session renewal before protected reads', () =>
  fixture(
    async (client) => {
      const signed = await client.login();
      const original = signed.data.user.id;
      await new Promise((resolve) => setTimeout(resolve, 350));
      const expired = await client.call('lookups');
      assert.equal(expired.status, 401);
      assert.equal(expired.data.error.code, 'access_expired');
      const session = await client.call('session');
      assert.equal(session.data.user, null);
      assert.equal(session.data.renewalAvailable, true);
      const renewed = await client.call('renew', {});
      assert.equal(renewed.status, 200);
      assert.equal(renewed.data.user.id, original);
      assert.equal((await client.call('lookups')).status, 200);
    },
    { accessDurationMs: 300 }
  ));

test('renewal retains CSRF and same-origin checks and cannot restore a destroyed session', () =>
  fixture(async (client) => {
    await client.login();
    assert.equal(
      (await client.call('renew', {}, { 'X-CSRF-Token': 'invalid' })).status,
      403
    );
    assert.equal(
      (await client.call('renew', {}, { Origin: 'https://other.invalid' })).status,
      403
    );
    assert.equal((await client.call('renew', {})).status, 200);
    await client.call('logout', {});
    await client.call('session');
    const denied = await client.call('renew', {});
    assert.equal(denied.status, 401);
    assert.equal(denied.data.error.code, 'auth');
    assert.equal((await client.call('session')).data.renewalAvailable, false);
  }));
