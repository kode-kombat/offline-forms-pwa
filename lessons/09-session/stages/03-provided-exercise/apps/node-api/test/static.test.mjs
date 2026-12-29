import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.mjs';

test('missing install assets fail404 while real browser navigation gets the public shell', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fieldnotes-static-'));
  fs.writeFileSync(
    path.join(folder, 'index.html'),
    '<!doctype html><h1>Public shell</h1>'
  );
  const app = createApp({ staticRoot: folder }),
    server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const resource of [
      '/sw.js',
      '/icon-512.png',
      '/manifest.webmanifest',
      '/assets/missing.js',
      '/assets/extensionless'
    ]) {
      const response = await fetch(origin + resource, {
        headers: { Accept: 'text/html' }
      });
      assert.equal(response.status, 404, resource);
      assert.equal((await response.json()).error.code, 'not_found', resource);
    }
    const navigation = await fetch(origin + '/inspections/example', {
      headers: { Accept: 'text/html' }
    });
    assert.equal(navigation.status, 200);
    assert.match(await navigation.text(), /Public shell/);
    const api = await fetch(origin + '/api');
    assert.equal(api.status, 404);
    assert.equal(api.headers.get('cache-control'), 'no-store');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    app.locals.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
