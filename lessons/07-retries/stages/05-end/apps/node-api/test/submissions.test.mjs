import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { createApp } from '../src/app.mjs';
async function fixture(fn, options = {}) {
  const app = createApp({ demo: true, ...options }),
    server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  function client() {
    let cookie = '',
      token = '';
    return {
      async call(route, body, headers = {}) {
        const res = await fetch(origin + '/api/' + route, {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            Cookie: cookie,
            ...(body === undefined
              ? {}
              : { 'Content-Type': 'application/json', 'X-CSRF-Token': token }),
            ...headers
          },
          body: body === undefined ? undefined : JSON.stringify(body)
        });
        for (const c of res.headers.getSetCookie())
          if (c.startsWith('fieldnotes.sid=')) cookie = c.split(';')[0];
        const data = (res.headers.get('content-type') || '').includes(
          'application/json'
        )
          ? await res.json()
          : Buffer.from(await res.arrayBuffer());
        if (data.csrfToken) token = data.csrfToken;
        return { status: res.status, data, headers: res.headers };
      },
      async login(username = 'Holmes') {
        await this.call('session');
        return (await this.call('login', { username, password: 'community-demo-2026' }))
          .data.user;
      }
    };
  }
  try {
    await fn({ app, client, origin });
  } finally {
    await new Promise((r) => server.close(r));
    app.locals.close();
  }
}
const form = () => ({
  title: 'Entrance light',
  location: 'hall',
  room: 'Kitchen',
  category: 'Lighting',
  notes: 'N'.repeat(6000)
});
const payload = (ownerId) => ({
  ownerId,
  operationId: randomUUID(),
  form: form(),
  attachments: []
});
const bytes = fs.readFileSync(
  new URL('../../../tests/fixtures/entrance-light.png', import.meta.url)
);
const photo = () => ({
  attachmentId: randomUUID(),
  name: 'entrance-light.png',
  base64: bytes.toString('base64')
});
test('one immutable operation, two equal sends, one durable report and exact original photo bytes', () =>
  fixture(async ({ app, client }) => {
    const c = client(),
      u = await c.login(),
      p = payload(u.id);
    p.attachments = [photo()];
    const a = await c.call('submissions', p),
      b = await c.call('submissions', p);
    assert.equal(a.status, 200);
    assert.equal(a.data.duplicate, false);
    assert.equal(b.data.receipt, a.data.receipt);
    assert.equal(b.data.duplicate, true);
    assert.equal(b.data.photos, 1);
    const image = await c.call(
      `submissions/${a.data.receipt}/photos/${p.attachments[0].attachmentId}`
    );
    assert.deepEqual(image.data, bytes);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.equal(image.headers.get('cache-control'), 'no-store');
    assert.equal(app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n, 1);
    const changed = structuredClone(p);
    changed.form.notes = 'Changed';
    assert.equal((await c.call('submissions', changed)).status, 409);
    const list = await c.call('submissions');
    assert.equal(list.data.reports.length, 1);
    assert.equal(list.data.reports[0].title, p.form.title);
    assert.equal(list.data.reports[0].form, undefined);
  }));
test('a disconnected acknowledgement retries to the existing receipt without another row', () =>
  fixture(
    async ({ app, client }) => {
      const c = client(),
        u = await c.login(),
        p = payload(u.id);
      p.attachments = [photo()];
      await assert.rejects(() => c.call('submissions', p));
      assert.equal(
        app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n,
        1
      );
      const r = await c.call('submissions', p);
      assert.equal(r.status, 200);
      assert.equal(r.data.duplicate, true);
      assert.equal(
        app.locals.db.prepare('SELECT COUNT(*) AS n FROM attachments').get().n,
        1
      );
    },
    {
      beforeAcknowledgement: (_req, res, result) => {
        if (!result.duplicate) res.destroy();
      }
    }
  ));
test('two simultaneous image requests recheck uniqueness after real asynchronous decoding', () =>
  fixture(async ({ app, client }) => {
    const c = client(),
      u = await c.login(),
      p = payload(u.id);
    p.attachments = [photo()];
    const results = await Promise.all([
      c.call('submissions', p),
      c.call('submissions', p)
    ]);
    assert.deepEqual(
      results.map((x) => x.status),
      [200, 200]
    );
    assert.equal(results[0].data.receipt, results[1].data.receipt);
    assert.equal(app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n, 1);
  }));
test('another account cannot submit, list or download the original account data', () =>
  fixture(async ({ client }) => {
    const a = client(),
      u = await a.login(),
      p = payload(u.id);
    p.attachments = [photo()];
    const first = await a.call('submissions', p);
    const b = client();
    await b.login('Watson');
    assert.equal((await b.call('submissions', p)).status, 403);
    assert.equal((await b.call('submissions')).data.reports.length, 0);
    assert.equal(
      (
        await b.call(
          `submissions/${first.data.receipt}/photos/${p.attachments[0].attachmentId}`
        )
      ).status,
      404
    );
    assert.equal((await client().call('submissions')).status, 401);
    assert.equal(
      (await a.call('submissions', p, { 'X-CSRF-Token': 'bad' })).status,
      403
    );
    assert.equal(
      (await a.call('submissions', p, { Origin: 'https://elsewhere.example' })).status,
      403
    );
  }));
test('invalid fields and photos cannot leave a partial report or attachment', () =>
  fixture(async ({ app, client }) => {
    const c = client(),
      u = await c.login();
    const bads = [];
    let p = payload(u.id);
    p.form.room = 'Retired';
    bads.push(p);
    p = payload(u.id);
    p.form.notes += 'N';
    bads.push(p);
    p = payload(u.id);
    p.attachments = [
      photo(),
      { ...photo(), base64: Buffer.from('not an image').toString('base64') }
    ];
    bads.push(p);
    p = payload(u.id);
    p.attachments = [photo()];
    p.attachments.push({ ...p.attachments[0] });
    bads.push(p);
    p = payload(u.id);
    p.attachments = [photo()];
    p.attachments[0].name = '';
    bads.push(p);
    p = payload(u.id);
    p.unexpected = 'secret';
    bads.push(p);
    p = payload(u.id);
    p.attachments = Array.from({ length: 5 }, photo);
    bads.push(p);
    p = payload(u.id);
    p.attachments = [
      {
        ...photo(),
        base64: fs
          .readFileSync(
            new URL('../../../tests/fixtures/over-12mp.png', import.meta.url)
          )
          .toString('base64')
      }
    ];
    bads.push(p);
    p = payload(u.id);
    p.attachments = Array.from({ length: 4 }, () => ({
      ...photo(),
      base64: Buffer.concat([bytes, Buffer.alloc(1800000 - bytes.length)]).toString(
        'base64'
      )
    }));
    bads.push(p);
    p = payload(u.id);
    p.attachments = [
      { ...photo(), base64: Buffer.alloc(2 * 1048576 + 1).toString('base64') }
    ];
    bads.push(p);
    for (const body of bads)
      assert.equal((await c.call('submissions', body)).status, 422);
    assert.equal(app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n, 0);
    assert.equal(
      app.locals.db.prepare('SELECT COUNT(*) AS n FROM attachments').get().n,
      0
    );
  }));
test('actual SQLite failure on second photo rolls back the report and both photos', () =>
  fixture(async ({ app, client }) => {
    const c = client(),
      u = await c.login(),
      p = payload(u.id);
    p.attachments = [photo(), photo()];
    app.locals.db.exec(
      "CREATE TRIGGER fail_photo BEFORE INSERT ON attachments WHEN (SELECT COUNT(*) FROM attachments)>0 BEGIN SELECT RAISE(ABORT,'isolated test failure'); END"
    );
    assert.equal((await c.call('submissions', p)).status, 500);
    assert.equal(app.locals.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n, 0);
    assert.equal(
      app.locals.db.prepare('SELECT COUNT(*) AS n FROM attachments').get().n,
      0
    );
    app.locals.db.exec('DROP TRIGGER fail_photo');
    assert.equal((await c.call('submissions', p)).status, 200);
  }));
test('body limit and compact bounded receipt cursor are enforced', () =>
  fixture(async ({ client }) => {
    const c = client(),
      u = await c.login();
    assert.equal((await c.call('submissions?before=bad')).status, 400);
    assert.equal((await c.call('submissions?before=0')).status, 400);
    const p = payload(u.id);
    p.extra = 'X'.repeat(11 * 1024 * 1024);
    assert.equal((await c.call('submissions', p)).status, 413);
  }));
