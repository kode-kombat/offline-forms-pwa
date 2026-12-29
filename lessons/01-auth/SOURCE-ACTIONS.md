# Lesson 01: detailed coding notes

[Start here](README.md) for public-repository setup, ordered changes and final corrections. The scene notes below describe the recorded exercises; some intermediate states deliberately fail. The final step and finish branch contain the reviewed source.

# Exact scene states and typed blocks

Every stage directory contains complete parseable files for that scene. Apply in stages.json order. These are teaching-source artifacts, not new public feature tags. All13 final changed files are supplied in source/auth-end. Running the stages sequentially must produce exactly the auth-end tree (excluding installed/generated files). The rehearsal verifies that equality.

## Setup and packages

From the directory containing source/offline-forms-kit.bundle: `git clone https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes`, `cd fieldnotes`, `git switch node-react/01-auth-start`, `git switch -c lesson-01-work`, `nvm use`, `npm ci`, `npm test`. Terminal1: `npm run dev:api`. Terminal2: `npm run dev:web`. Browser54261. Stop terminal1 before04.

Scene04 explicitly replace root package.json, apps/node-api/package.json and package-lock.json with supplied04-packages files, explaining the pinned packages and new start:api/start scripts. Then `npm ci`. Add supplied database.mjs and replace server.mjs. Do not start the server until05 is complete.

Scene05 explicitly replace the entire original app.mjs, including removing its old terminal /api404 handler, with the complete05-session scaffold. It includes imports, configurable createApp, DB/store setup, middleware/session route, API method allowlist, static frontend serving, error handler and return/closing braces. Explain supplied boilerplate as a paste. The session route is already in the scaffold. Select and retype that complete existing route as a labeled guided explanation; do not insert a duplicate. Restart `SEED_DEMO=1 npm run dev:api`. Browser /api/session shows user:null. No login endpoint is promised before06.

Scene06 insert login and protected lookups BEFORE `if (staticRoot)`; the complete06 file is the comparison state. Scene07a replaces React markup/styles with a scaffold whose three handlers explicitly say not connected yet. Then07b replaces only checkSession;07c replaces only the submit placeholder. Scene07d fixes the Vite dev proxy as described below. Scene08 adds server logout before static serving, and replaces only the React logout placeholder. Scene10 copies both test files and the final README/implementation notes, then runs tests/build/built-server commands.

## 05 Session scaffold

```js
import express from 'express';
import session from 'express-session';
import { csrfSync } from 'csrf-sync';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import { openDatabase, seedDemo, authenticate, SQLiteSessions } from './database.mjs';

export function createApp(options = {}) {
  const {
    database = ':memory:',
    secret = 'local-test-only-session-secret-do-not-deploy',
    production = false,
    demo = false,
    staticRoot = null,
    trustProxy = false
  } = options;
  if (production && (secret.length < 32 || secret.startsWith('local-test')))
    throw Error('Production requires SESSION_SECRET.');
  const db = openDatabase(database);
  if (demo) seedDemo(db);
  const store = new SQLiteSessions(db),
    app = express();
  app.locals.close = () => {
    store.close();
    db.close();
  };
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/health', (_req, res) =>
    res.json({ status: 'ok', backend: 'node-express', contractVersion: '1' })
  );
  app.use('/api', (req, res, next) => {
    const method = {
      '/session': 'GET',
      '/login': 'POST',
      '/logout': 'POST',
      '/lookups': 'GET'
    }[req.path];
    if (!method)
      return res
        .status(404)
        .json({ error: { code: 'not_found', message: 'Unknown API endpoint.' } });
    if (req.method !== method)
      return res
        .set('Allow', method)
        .status(405)
        .json({ error: { code: 'method', message: 'Method not allowed.' } });
    next();
  });
  app.use('/api', express.json({ limit: '16kb' }));
  app.use(
    '/api',
    session({
      name: 'fieldnotes.sid',
      secret,
      store,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: production,
        maxAge: 30 * 86400000
      }
    })
  );
  const { generateToken, csrfSynchronisedProtection } = csrfSync();
  app.get('/api/session', (req, res) =>
    res.json({ user: req.session.user || null, csrfToken: generateToken(req) })
  );
  app.use('/api', (req, res, next) => {
    if (
      req.method === 'POST' &&
      req.headers.origin &&
      req.headers.origin !== (options.origin || `${req.protocol}://${req.get('host')}`)
    )
      return res
        .status(403)
        .json({ error: { code: 'csrf', message: 'Different-site request rejected.' } });
    csrfSynchronisedProtection(req, res, next);
  });
  const limiter = rateLimit({
    windowMs: 60000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) =>
      res
        .status(429)
        .json({
          error: {
            code: 'rate_limit',
            message: 'Too many sign-in attempts. Wait a minute.'
          }
        })
  });
  if (staticRoot) {
    app.use((_req, res, next) => {
      res.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
      );
      next();
    });
    app.use(express.static(staticRoot));
    app.get('/{*path}', (_req, res) =>
      res.sendFile(path.resolve(staticRoot, 'index.html'))
    );
  }
  app.use((error, _req, res, _next) => {
    if (error.code === 'EBADCSRFTOKEN')
      return res
        .status(403)
        .json({
          error: { code: 'csrf', message: 'Refresh session security and retry.' }
        });
    if (error.type === 'entity.too.large')
      return res
        .status(413)
        .json({ error: { code: 'invalid', message: 'Request too large.' } });
    if (error instanceof SyntaxError)
      return res
        .status(400)
        .json({ error: { code: 'invalid', message: 'Invalid JSON request.' } });
    res
      .status(500)
      .json({ error: { code: 'server', message: 'The request could not complete.' } });
  });
  return app;
}
```

## 06 Login handler

```js
  app.post('/api/login', limiter, async (req, res) => {
    const user = authenticate(db, req.body?.username, req.body?.password);
    if (!user)
      return res
        .status(401)
        .json({
          error: { code: 'credentials', message: 'Check your username and password.' }
        });
    await new Promise((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve()))
    );
    req.session.user = user;
    const csrfToken = generateToken(req);
    await new Promise((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve()))
    );
    res.json({ user, csrfToken });
  });
```

## 06 Protected reference data

```js
  app.get('/api/lookups', (req, res) => {
    if (!req.session.user)
      return res
        .status(401)
        .json({
          error: { code: 'sign_in', message: 'Sign in before reading protected data.' }
        });
    res.json({
      version: '1',
      locations: [
        { id: 'hall', name: 'Community hall', rooms: ['Main room', 'Kitchen'] },
        {
          id: 'library',
          name: 'Neighborhood library',
          rooms: ['Reading room', 'Entrance']
        }
      ],
      categories: ['Lighting', 'Water leak', 'Access', 'Other']
    });
  });
```

## 07b Session restoration

```js
  async function checkSession() {
    const data = await api('session');
    setUser(data.user);
    setObserved({ path: '/api/session', status: 200, body: { user: data.user } });
  }
```

## 07c Submit handler

```js
              await api('session');
              const result = await api('login', {
                username: data.get('username'),
                password: data.get('password')
              });
              setUser(result.user);
              form.reset();
              await checkSession();
              setNotice('Signed in. Reload to check session persistence.');
```

## 08 Server logout

```js
  app.post('/api/logout', async (req, res) => {
    await new Promise((resolve, reject) =>
      req.session.destroy((error) => (error ? reject(error) : resolve()))
    );
    res.clearCookie('fieldnotes.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: production,
      path: '/'
    });
    res.json({ ok: true });
  });
```

## 08 React logout

```js
                await api('logout', {});
                await checkSession();
                setNotice('Signed out. The server session is revoked.');
```

## Final commands

`npm test` (six tests); `npm run build`; `SEED_DEMO=1 SERVE_WEB=1 npm run start:api` (built browser on54260). Stop watch API before starting built server. Keep .local intact for restart verification. `git diff node-react/01-auth-start --stat`; compare actual end via `git add apps package.json package-lock.json README.md docs/IMPLEMENTATION.md`, then `git diff --cached node-react/01-auth-end-v0.1.1 -- apps package.json package-lock.json README.md docs/IMPLEMENTATION.md` (empty for exact rehearsal).

## 07d / Correct the observed dev proxy mismatch

After the first real form POST, the string shorthand proxy produces Different-site request rejected. Preserve that actual failure before fixing it. The final config is the complete file in stages/07d-dev-proxy/apps/react-web/vite.config.js: explicit target plus changeOrigin:false. This is the new13th end-source change. Apply the same setting in the recording-only .local/vite-recording.mjs override; that override is outside the tracked application source.

For diagnosis only, insert the following temporary middleware before the first API method guard. Show only method, Origin and Host from the actual POST, never credentials/cookies/CSRF. Remove the whole snippet after confirming the fix so app.mjs returns byte-for-byte to its07c state.

```js
  app.use('/api', (req, _res, next) => {
    console.log({ method: req.method, origin: req.get('origin') || '(none)', host: req.get('host') });
    next();
  });
```

Replay the wrong password: before the fix, Origin points to frontend while Host is rewritten to backend. After changeOrigin:false, the server constructs the same origin from the preserved Host and the wrong password reaches the credential check. Wrong password must now show Check your username and password; correct credentials sign in and reload persists. Verify logout401 after08 adds the logout handler. A foreign Origin still returns403. Do not disable origin/CSRF checks. The recorded temporary middleware is not retained in the delivered end.

Exact foreign-Origin negative check (normal lesson API):

```sh
curl -sS -X POST -H 'Origin: https://foreign.invalid' -H 'Content-Type: application/json' --data '{}' -w '\nHTTP %{http_code}\n' http://127.0.0.1:54260/api/login
```

For the isolated recording, use the same command with54266 instead of54260. Expected body: error.code csrf, message Different-site request rejected; HTTP403. This POST has no real credentials/cookies and is rejected before authentication. The header is a diagnostic input; no request is sent to foreign.invalid. Recording-only proxy object is `proxy: { '/api': { target: 'http://127.0.0.1:54266', changeOrigin: false } }`.
