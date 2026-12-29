> Corrected checkpoint: `node-react/02-shell-end-v0.1.3`. Follow the revised archive START-HERE. Earlier filming commit/count references below describe historical captures; the current source manifest and new tag identify this delivery. The worker source is formatted for branch-by-branch reading; public-shell policy is retained.

# Part02 — Installable shell and offline reopening

This end checkpoint builds on the complete Part01 Node/React authentication source. Start: node-react/02-shell-start-v0.1.0 at c473079250b4ac31e17ef7466d84d5b826407c10.

## Persistent login from Part01

This checkpoint includes the completed Node/React login feature and adds the offline app shell. Drafts, photo storage and submission queues are not yet implemented.

From this repository root, using Node22.19.x:

```sh
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Open http://127.0.0.1:54260. Sign in with the published synthetic localhost fixture Holmes / community-demo-2026. Do not reuse it for real accounts or expose the seeded development app publicly.

1. Before login, Check protected endpoint displays401.
2. Sign in. Check session shows the server's authenticated user; Check protected endpoint returns200.
3. Reload the page and verify the same server session restores the UI.
4. Sign out; Check session shows user:null and protected data returns401 again.
5. Stop/restart the Node process using the same .local folder/secret; an unexpired existing session remains valid. Use a separate browser profile when comparing start/end editions.

The displayed response is actual API output; cookie/CSRF values are deliberately omitted. Auth uses established express-session and csrf-sync, persistent SQLite sessions, session-ID regeneration after login, HttpOnly/SameSite cookies and a sign-in limiter. Password verification uses Node scrypt. The cookie is an opaque signed session identifier, not browser-stored authorization or the password.

Relevant files: apps/node-api/src/app.mjs (middleware/routes), database.mjs (users/session store), server.mjs (private local secret and server); apps/react-web/src/main.jsx (actual form and response checks). npm test covers API/CSRF/owner-independent persistence boundaries. Client and server are separate real applications; Vite dev mode can run in a second terminal for code edits, or the built app can be served by Node for the single-origin demonstration.

.local contains private generated secret, database and sessions; excluded from Git. Do not delete it to debug useful data. This is an offline interface with online server authentication, not offline authorization, a production deployment/security certification or a finished collection. Follow the later project guides before production.

## Develop through Vite

Terminal1: `SEED_DEMO=1 npm run dev:api`. Terminal2: `npm run dev:web`. Open http://127.0.0.1:54261. Use Node22.19 in each terminal. The explicit proxy keeps `changeOrigin:false` so the forwarded Host agrees with the browser Origin. Vite string shorthand rewrites Host, which causes the server origin check to reject sign-in. Keep origin/CSRF validation enabled. The built Node-served app uses54260 without this development proxy.

## Verify this feature in the built app

Run `npm ci`, `npm test`, `npm run build`, then `SEED_DEMO=1 SERVE_WEB=1 npm run start:api`. Open http://127.0.0.1:54260 while online. Wait for **Ready for offline reopening on this device**. Set browser network mode to Offline and reload: the real React interface must reopen, while `/api/session` and protected requests must fail without cached responses. Reconnect and use Check session to recover the server identity.

The install manifest and192/512 icons support browser installation on HTTPS or localhost; a physical-phone install is not certified by desktop emulation. Vite development intentionally does not register the worker. Use an isolated origin/profile for checkpoint tests; do not mix editions on the same origin without preserving or deliberately clearing their prior local data.

The generated worker precaches only the public build shell and fingerprinted assets. It never caches `/api` or `/api/*`, non-GET or cross-origin requests. Changed builds use a new cache fingerprint. No skipWaiting: an update waits for existing tabs to close before activation removes older shell caches. Shell updates do not implement form or photo persistence.

## Automated browser proof

`npm run test:browser` builds and runs isolated Chrome sessions at390/1440 pixels, actual offline reload/API failure/reconnect/logout, a two-tab waiting update, cache cleanup after tabs close, and a failed initial precache. Install Chrome first, or use `PWA_BROWSER=chromium` with Playwright Chromium installed. Evidence is written under ignored `.local/shell-proof`. Tests use their own random port/database; they do not clear your ordinary local app data. They rebuild the checkpoint bundle to exercise a genuine version change.
