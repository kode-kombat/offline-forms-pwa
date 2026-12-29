# 05. Cache dropdown choices — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/05-references-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/05-references-end-v0.1.2)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/05-references-end-v0.1.2` at `af9aadd2cb5c376e365d9d3f77202d16d62c20ed`. The immutable start is `node-react/05-references-start-v0.1.2`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Validate downloaded choices

Open [`packages/offline-core/references.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/05-references-end-v0.1.2/packages/offline-core/references.js).

Parse the protected reference payload before saving it. Invalid or incomplete data must not replace the last usable set. Keep owner, version and download-time information with a successfully committed reference set.

### 2. Commit the reference set

Open [`packages/offline-core/storage.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/05-references-end-v0.1.2/packages/offline-core/storage.js).

Wait for durable storage before reporting that lists are downloaded. Keep reference data associated with the verified account. Offline mode can use committed choices, but it cannot fetch a new protected list.

### 3. Reset dependent choices

Open [`apps/react-web/src/offline-shell.jsx`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/05-references-end-v0.1.2/apps/react-web/src/offline-shell.jsx).

When the location changes, clear a room that no longer belongs to that location. Preserve unrelated dirty notes. Test a failed refresh, then reconnect and explicitly refresh again; a recovered session alone is not proof that a reference download succeeded.

## Check the result before continuing

Download lists online, fill dependent location/room fields, then work offline. Change the location and confirm the old room is cleared. A failed refresh should retain usable committed choices and your unrelated notes.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
npx playwright install chrome
npm run test:browser:references
npm run test:browser:navigation
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
