# 06. Queue submissions without duplicates — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/06-outbox-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/06-outbox-end-v0.1.2)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/06-outbox-end-v0.1.2` at `b5e0a5d952bffe1e09625e8ab150043cb8f9a98f`. The immutable start is `node-react/06-outbox-start-v0.1.2`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Freeze the queued submission

Open [`packages/offline-core/engine.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/06-outbox-end-v0.1.2/packages/offline-core/engine.js).

Keep Save and Queue separate. Queue creates a stable operation ID and immutable snapshot of form/photo bytes belonging to the original account. A later retry sends that same ID and body; it must not silently pick up edits from a different draft.

### 2. Make server writes atomic and idempotent

Open [`apps/node-api/src/submissions.mjs`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/06-outbox-end-v0.1.2/apps/node-api/src/submissions.mjs).

Store a report and its photo rows in one database transaction. Use the original owner and operation ID to recognize an accepted retry. A dropped HTTP response can leave the client uncertain even though the server already committed the report.

### 3. Persist the local receipt

Open [`packages/offline-core/storage.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/06-outbox-end-v0.1.2/packages/offline-core/storage.js).

Keep the row queued or unconfirmed until a valid receipt is committed locally. Repeating a send should recover the existing server receipt, not create a second report. Keep the separate editor draft intact while inspecting the queue.

## Check the result before continuing

Queue while offline, reconnect and send. Retry the same operation after an uncertain response. Verify one accepted report with its photo bytes and a committed local receipt; the next editable draft must stay separate.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
npx playwright install chrome
npm run test:browser:outbox
npm run test:browser:navigation
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
