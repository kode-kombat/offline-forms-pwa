# 08. Build a manual sync dashboard — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/08-sync-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/08-sync-end-v0.1.2)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/08-sync-end-v0.1.2` at `91834951c102027bc49cfc3cf8bf94444c5959ab`. The immutable start is `node-react/08-sync-start-v0.1.2`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Capture and coordinate the batch

Open [`packages/offline-core/engine.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/08-sync-end-v0.1.2/packages/offline-core/engine.js).

Read syncAll separately from sendOne. In an automatic tick, recheck batchBusy and batchStop after awaiting session state. This stops that app instance from beginning automatic delivery while its manual batch is running. Durable per-row leases coordinate delivery with other views. Work from the selected set and report rows that were skipped or never attempted.

### 2. Show actionable queue status

Open [`apps/react-web/src/main.jsx`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/08-sync-end-v0.1.2/apps/react-web/src/main.jsx).

Display each row’s status, error and next eligible time. Distinguish Sent, waiting, authentication required and blocked content. Manual Send and Sync all must not erase the user’s separate editor draft.

### 3. Explain an interrupted batch

Open [`packages/offline-core/engine.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/08-sync-end-v0.1.2/packages/offline-core/engine.js).

If connection or account authority changes mid-batch, stop and retain an explicit reason and remaining count. Stop after current lets an in-flight receipt finish; it is not a promise to cancel a request already accepted by the server.

## Check the result before continuing

Queue several valid forms, sync the batch and inspect each outcome. Exercise Stop after current and an interrupted session. Confirm the summary distinguishes completed rows from unattempted rows and preserves unrelated notes.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
npx playwright install chrome
npm run test:browser:sync
npm run test:browser:navigation
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
