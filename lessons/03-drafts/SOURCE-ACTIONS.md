# 03. Save local form drafts — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/03-drafts-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/03-drafts-end-v0.1.3)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/03-drafts-end-v0.1.3` at `c6d7e44e107b59258cf2bc94fa9db9ac3d2e0483`. The immutable start is `node-react/03-drafts-start-v0.1.0`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Wait for the database transaction

Open [`packages/offline-core/storage.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/03-drafts-end-v0.1.3/packages/offline-core/storage.js).

Read the IndexedDB open and write helpers. A request success callback does not prove the complete transaction committed. Resolve the save operation on transaction completion and reject it on abort/error. Keep the editor open with the user’s text when a save fails.

### 2. Separate editing from saved state

Open [`packages/offline-core/engine.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/03-drafts-end-v0.1.3/packages/offline-core/engine.js).

Connect the submit action to an awaited save. Update the saved status only after the storage promise completes. Keep local save messages separate from session/network messages so signing in cannot falsely announce that an unsaved draft is stored.

### 3. Wire the form to the engine

Open [`apps/react-web/src/offline-shell.jsx`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/03-drafts-end-v0.1.3/apps/react-web/src/offline-shell.jsx).

Use the existing controlled inputs and save action. Make one change, save a synthetic note, reload the same origin and open the saved draft. Test the pending-Open correction at the finish: a delayed storage operation must not overwrite newer editor text or cross the original account boundary.

## Check the result before continuing

Save a note, reopen it after reload, and confirm unsaved text survives a failed save. Run the navigation test to hold a real IndexedDB transaction while attempting Open; the unrelated editor must remain intact.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
npx playwright install chrome
npm run test:browser
npm run test:browser:storage
npm run test:browser:navigation
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
