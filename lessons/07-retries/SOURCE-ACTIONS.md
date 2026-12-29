# 07. Persist automatic retries — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/07-retries-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/07-retries-end-v0.1.2)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/07-retries-end-v0.1.2` at `6f7487032fe4b9b450ea2a03988343d57c508ec2`. The immutable start is `node-react/07-retries-start-v0.1.2`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Calculate the next eligible attempt

Open [`packages/offline-core/retry.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/07-retries-end-v0.1.2/packages/offline-core/retry.js).

Read the retry base, cap, jitter and Retry-After parsing together. Client backoff is a retry policy; a valid server minimum can require waiting longer. Persist the resulting deadline instead of keeping it only in an in-memory timer.

### 2. Keep delivery independent of editing

Open [`packages/offline-core/engine.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/07-retries-end-v0.1.2/packages/offline-core/engine.js).

Give background delivery its own guard. A slow send must not lock unrelated form editing. Reconcile persisted deadlines and expired leases after reopening. Automatic retries only run when the browser permits the app to execute.

### 3. Check ownership and pause when claiming work

Open [`packages/offline-core/storage.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/07-retries-end-v0.1.2/packages/offline-core/storage.js).

Coordinate a row’s original-owner lease with its committed automatic-sync preference. Missing a cross-tab message must not bypass Pause. An already-started request may finish; Pause prevents later automatic claims.

## Check the result before continuing

Cause a retryable server failure in the provided fixture, reload and inspect the stored deadline. Check Pause, server Retry-After, a held request while editing another draft, and owner/auth failures separately.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
npx playwright install chrome
npm run test:scheduler
npm run test:browser:retries
npm run test:browser:navigation
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
