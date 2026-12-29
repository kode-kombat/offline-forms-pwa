# Part01 end — persistent Node/React login

This is the complete **auth-end** feature checkpoint. It builds on the real `node-react/01-auth-start` foundation. Later offline/photo/queue features are not included or required.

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

.local contains private generated secret, database and sessions; excluded from Git. Do not delete it to debug useful data. This is an online auth lesson, not offline authorization, a production deployment/security certification or a finished collection. Follow the later project guides before production.

## Develop through Vite

Terminal1: `SEED_DEMO=1 npm run dev:api`. Terminal2: `npm run dev:web`. Open http://127.0.0.1:54261. Use Node22.19 in each terminal. The explicit proxy keeps `changeOrigin:false` so the forwarded Host agrees with the browser Origin. Vite string shorthand rewrites Host, which causes the server origin check to reject sign-in. Keep origin/CSRF validation enabled. The built Node-served app uses54260 without this development proxy.
