# 01. Persistent login — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/01-auth-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/01-auth-end-v0.1.1)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/01-auth-end-v0.1.1` at `c473079250b4ac31e17ef7466d84d5b826407c10`. The immutable start is `node-react/01-auth-start-v0.1.0`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Persist users and sessions

Open [`apps/node-api/src/database.mjs`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/01-auth-end-v0.1.1/apps/node-api/src/database.mjs).

Read the database helper before adding routes. It opens SQLite, verifies a submitted password and implements the session-store interface. The browser receives a session identifier; it does not receive the stored password hash. Keep the database and the local session secret across a server restart.

### 2. Connect middleware before routes

Open [`apps/node-api/src/app.mjs`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/01-auth-end-v0.1.1/apps/node-api/src/app.mjs).

Add the session middleware before endpoints that read req.session. The session endpoint reports the server’s current user. On login, verify the submitted credentials, regenerate the session identifier, save the authenticated user and wait for session persistence before responding. A username typed into React is not authorization.

### 3. Restore and display the server session

Open [`apps/react-web/src/main.jsx`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/01-auth-end-v0.1.1/apps/react-web/src/main.jsx).

Start with the sign-in form. On page load, request /api/session; after a successful login update the form from the server response. Show an error when the server rejects credentials. Implement logout by calling the server before reporting success in the UI.

### 4. Check the development proxy

Open [`apps/react-web/vite.config.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/01-auth-end-v0.1.1/apps/react-web/vite.config.js).

Keep changeOrigin:false on the /api proxy. This preserves the frontend Host used by the server’s Origin check. Do not disable the Origin or CSRF checks to hide a proxy failure. Test from the Vite page on port 54261, then separately from the built app on 54260.

## Check the result before continuing

Sign in with the local fixture, reload, check the protected endpoint, restart using the same local database/secret, then sign out and verify access is rejected. Wrong credentials and a foreign Origin must still fail.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
