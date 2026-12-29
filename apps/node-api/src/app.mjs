import express from 'express';
import session from 'express-session';
import { csrfSync } from 'csrf-sync';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import { LOOKUPS } from './reference-data.mjs';
import { mountSubmissions } from './submissions.mjs';
import { openDatabase, seedDemo, authenticate, SQLiteSessions } from './database.mjs';

export function createApp(options = {}) {
  const {
    database = ':memory:',
    secret = 'local-test-only-session-secret-do-not-deploy',
    production = false,
    demo = false,
    staticRoot = null,
    trustProxy = false,
    accessDurationMs = 5 * 60 * 1000
  } = options;
  if (production && (secret.length < 32 || secret.startsWith('local-test')))
    throw Error('Production requires SESSION_SECRET.');
  if (
    !Number.isFinite(accessDurationMs) ||
    accessDurationMs < 1 ||
    accessDurationMs > 86400000
  )
    throw Error('Access duration must be between1ms and one day.');
  if (production) {
    let canonical;
    try {
      canonical = new URL(options.origin);
    } catch {
      throw Error('Production requires canonical HTTPS APP_ORIGIN.');
    }
    if (canonical.protocol !== 'https:' || canonical.origin !== options.origin)
      throw Error('Production requires canonical HTTPS APP_ORIGIN.');
    if (demo || options.testMode)
      throw Error('Production must not seed demo accounts or enable test mode.');
    if (trustProxy !== 'loopback')
      throw Error('Production recipe requires a trusted loopback reverse proxy.');
  }
  const db = openDatabase(database);
  if (demo) seedDemo(db);
  const store = new SQLiteSessions(db),
    app = express();
  app.locals.db = db;
  app.locals.close = () => {
    store.close();
    db.close();
  };
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', trustProxy === 'loopback' ? 'loopback' : 1);
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    if (req.path === '/api' || req.path.startsWith('/api/'))
      res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/health', (_req, res) =>
    res.json({ status: 'ok', backend: 'node-express', contractVersion: '1' })
  );
  app.use('/api', (req, res, next) => {
    const method =
      {
        '/session': 'GET',
        '/login': 'POST',
        '/logout': 'POST',
        '/renew': 'POST',
        '/lookups': 'GET',
        '/submissions': 'GET, POST'
      }[req.path] ||
      (/^\/submissions\/\d+\/photos\/[a-f0-9-]+$/i.test(req.path) ? 'GET' : null);
    if (!method)
      return res
        .status(404)
        .json({ error: { code: 'not_found', message: 'Unknown API endpoint.' } });
    if (!method.split(', ').includes(req.method))
      return res
        .set('Allow', method)
        .status(405)
        .json({ error: { code: 'method', message: 'Method not allowed.' } });
    next();
  });
  app.use((req, res, next) => {
    if (production && (!req.secure || req.get('host') !== new URL(options.origin).host))
      return res
        .status(403)
        .json({
          error: {
            code: 'https_origin',
            message: 'Use this application’s canonical HTTPS origin.'
          }
        });
    next();
  });
  const smallJSON = express.json({ limit: '16kb' });
  app.use('/api', (req, res, next) =>
    req.path === '/submissions' ? next() : smallJSON(req, res, next)
  );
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
  const currentAccess = (req) =>
    Boolean(
      req.session.user &&
      Number.isFinite(req.session.accessUntil) &&
      req.session.accessUntil > Date.now()
    );
  app.get('/api/session', (req, res) =>
    res.json({
      user: currentAccess(req) ? req.session.user : null,
      renewalAvailable: Boolean(req.session.user && !currentAccess(req)),
      csrfToken: generateToken(req)
    })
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
      res.status(429).json({
        error: {
          code: 'rate_limit',
          message: 'Too many sign-in attempts. Wait a minute.'
        }
      })
  });
  app.post('/api/login', limiter, async (req, res) => {
    const user = authenticate(db, req.body?.username, req.body?.password);
    if (!user)
      return res.status(401).json({
        error: { code: 'credentials', message: 'Check your username and password.' }
      });
    await new Promise((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve()))
    );
    req.session.user = user;
    req.session.accessUntil = Date.now() + accessDurationMs;
    const csrfToken = generateToken(req);
    await new Promise((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve()))
    );
    res.json({ user, csrfToken });
  });
  // Renewal uses the existing server-side session, HttpOnly cookie and CSRF library.
  // There is no bearer/refresh credential stored in browser JavaScript or public cache.
  app.post('/api/renew', async (req, res) => {
    if (!req.session.user)
      return res.status(401).json({
        error: { code: 'auth', message: 'Sign in again to renew server access.' }
      });
    req.session.accessUntil = Date.now() + accessDurationMs;
    const csrfToken = generateToken(req);
    await new Promise((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve()))
    );
    res.json({ user: req.session.user, csrfToken });
  });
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
  app.use('/api', (req, res, next) => {
    if (!req.session.user)
      return res.status(401).json({
        error: {
          code: 'auth',
          message: 'Sign in before accessing saved reports and choices.'
        }
      });
    if (!currentAccess(req))
      return res.status(401).json({
        error: {
          code: 'access_expired',
          message: 'Short server access expired. Renew this session or sign in again.'
        }
      });
    next();
  });
  app.get('/api/lookups', (req, res) => {
    if (!req.session.user)
      return res.status(401).json({
        error: { code: 'sign_in', message: 'Sign in before reading protected data.' }
      });
    res.json(LOOKUPS);
  });
  mountSubmissions(app, db, options.beforeAcknowledgement);

  if (staticRoot) {
    app.use((_req, res, next) => {
      res.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
      );
      next();
    });
    app.use(express.static(staticRoot));
    app.get('/{*path}', (req, res) => {
      // Missing worker/scripts/icons must fail installation, never masquerade as HTML.
      const fileRequest = path.extname(req.path) || req.path.startsWith('/assets/');
      if (fileRequest || !req.get('Accept')?.includes('text/html'))
        return res
          .status(404)
          .json({ error: { code: 'not_found', message: 'Unknown public resource.' } });
      res.sendFile(path.resolve(staticRoot, 'index.html'));
    });
  }
  app.use((error, _req, res, _next) => {
    if (error.code === 'EBADCSRFTOKEN')
      return res.status(403).json({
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
