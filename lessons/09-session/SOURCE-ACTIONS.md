# 09. Recover an expired session — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/09-session-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/09-session-end-v0.1.2)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/09-session-end-v0.1.2` at `63d84946ec75078f0f43fff42f4b79406c263d5a`. The immutable start is `node-react/09-session-start-v0.1.2`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Separate access expiry from session expiry

Open [`apps/node-api/src/app.mjs`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/09-session-end-v0.1.2/apps/node-api/src/app.mjs).

Read the protected-route authority check and renewal endpoint. A longer-lived session cookie can remain valid while a shorter access permission expires. Renewal still needs the existing session plus the server’s Origin and CSRF protections.

### 2. Bound automatic renewal

Open [`packages/offline-core/engine.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/09-session-end-v0.1.2/packages/offline-core/engine.js).

Share one renewal operation for concurrent requests, then replay the same request once. Do not create an unlimited renew/retry loop. If the server session is gone, surface a sign-in requirement while retaining the immutable local submission.

### 3. Resume only the original owner’s rows

Open [`packages/offline-core/engine.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/09-session-end-v0.1.2/packages/offline-core/engine.js).

After a verified sign-in, resumeOriginalAuthRows makes that account’s eligible auth-stopped rows available again. Preserve their IDs, contents, receipts/history and the user’s Pause setting. Signing into a different account must not send another account’s queued forms.

## Check the result before continuing

Use the supplied session test fixtures for short-access expiry and lost sessions. Verify bounded renewal, then original-owner sign-in resumption when renewal is unavailable. Existing local photos and queue IDs must be retained.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
npx playwright install chrome
npm run test:browser:session
npm run test:browser:navigation
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
