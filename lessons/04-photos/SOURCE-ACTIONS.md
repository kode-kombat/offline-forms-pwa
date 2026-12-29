# 04. Attach photos offline — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/04-photos-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/04-photos-end-v0.1.2)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/04-photos-end-v0.1.2` at `54743719fb008bf8867ac30393cb34686da8cd70`. The immutable start is `node-react/04-photos-start-v0.1.3`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Validate and retain image bytes

Open [`packages/offline-core/photos.js`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/04-photos-end-v0.1.2/packages/offline-core/photos.js).

Read preparePhotos and the actual size/type/dimension limits before wiring the file input. Keep the selected Blob and metadata with the draft. A filename or temporary preview URL cannot reconstruct the photo after reopening the app.

### 2. Manage preview lifetime

Open [`apps/react-web/src/offline-shell.jsx`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/04-photos-end-v0.1.2/apps/react-web/src/offline-shell.jsx).

Connect file selection and display Blob previews. Release object URLs when a preview is replaced or unmounted; do not revoke the active image before it is displayed. Allow selecting the same file again by resetting the file input appropriately.

### 3. Allow only the needed preview source

Open [`apps/node-api/src/app.mjs`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/04-photos-end-v0.1.2/apps/node-api/src/app.mjs).

If the preview is blocked, inspect the image Content Security Policy. Permit Blob images for previews without broadly disabling the policy. Save, reload offline, reopen the draft and verify the image comes from stored bytes rather than an old temporary URL.

## Check the result before continuing

Attach the supplied synthetic fixture or your own harmless image, save, reload offline and reopen it. Try an invalid or oversized file and confirm an error is shown without destroying the existing draft.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
npx playwright install chrome
npm run test:browser:photos
npm run test:browser:navigation
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
