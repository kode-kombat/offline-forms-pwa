# 02. Reopen the app offline — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/02-shell-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/02-shell-end-v0.1.3)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/02-shell-end-v0.1.3` at `2bd6c739de4a18a5ce693dfd04917a1516f4de3e`. The immutable start is `node-react/02-shell-start-v0.1.0`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Serve only the public offline shell

Open [`apps/node-api/src/app.mjs`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/02-shell-end-v0.1.3/apps/node-api/src/app.mjs).

Keep authenticated API responses out of the public shell cache. Read the worker install, activation and fetch handlers separately. A missing install asset must return 404; an HTML navigation fallback must not make a missing icon appear to be a valid cached image.

### 2. Register the worker and show real readiness

Open [`apps/react-web/src/offline-shell.jsx`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/02-shell-end-v0.1.3/apps/react-web/src/offline-shell.jsx).

Connect registration to an actual readiness message. A worker that is merely registered has not necessarily completed its installation or taken control. Reload while online, wait for the ready state, then switch the browser offline and reload the same built-app URL.

### 3. Describe the installable application

Open [`apps/react-web/public/manifest.webmanifest`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/02-shell-end-v0.1.3/apps/react-web/public/manifest.webmanifest).

Inspect the manifest and its icon paths alongside the public assets. Keep these files public and independent of login. Offline reopening means the shell loads; it does not grant access to protected server data or implement saved form drafts yet.

## Check the result before continuing

Use the built app. Wait for offline readiness, switch the browser offline, then reload the same URL. Also request a missing static image while online and confirm it is a 404, not an HTML success.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
