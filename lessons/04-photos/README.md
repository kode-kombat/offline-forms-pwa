# 04. Attach photos offline

[All lessons](../../README.md) · [Video and article](https://kodekombat.com/posts/pwa-offline-photo-attachments) · [Feature diff](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/04-photos-start-v0.1.3...node-react/04-photos-end-v0.1.2)

## Start here

```sh
git clone --branch node-react/04-photos-start https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-04
cd fieldnotes-04
git switch -c my-lesson-04
nvm use
npm ci
npm test
```

The starter contains this lesson's prerequisites. This feature is intentionally unfinished. Use Node 22.19.0 and npm; `.nvmrc` selects the version. Install nvm separately if you use it; otherwise install that Node version directly. You do not have to buy anything or complete the previous videos.

For development, run `SEED_DEMO=1 npm run dev:api` in one terminal and `npm run dev:web` in a second terminal, from the same project directory. Open http://127.0.0.1:54261. The fictional local account is **Holmes / community-demo-2026** once the login feature is implemented. Keep these demo credentials on localhost.

## Follow one change at a time

Open [the detailed coding notes](SOURCE-ACTIONS.md) beside your editor. Each step below has its complete changed files, an exact Git diff and a source checkpoint. Read the diff, make the change, then check the browser before continuing. Intermediate exercises can deliberately fail; they are labeled as exercises, not working releases.

The `steps/` refs are complete application snapshots, so you can inspect a small change without keeping up with typing. For example:

```sh
git show --stat steps/04-photos/01-02-start
git show steps/04-photos/01-02-start -- apps packages
```

Save your edits in your own branch before trying another checkpoint. To try a step without disturbing your work, open it in a separate directory:

```sh
git worktree add --detach ../lesson-04-step steps/04-photos/01-02-start
```

Run `npm ci` in that directory. Use only one running demo at a time; stop the earlier API and frontend terminals before opening another checkpoint.

### 01. 02-start

Complete local text drafts/auth/shell.

[Read this change](01-02-start.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/04-photos/01-02-start)

- No file changes; this is the initial inspection state.

### 02. 03-provided-exercise

Supplied photo validation/engine/UI/tests; file-change and preview lifetime deliberately unfinished.

[Read this change](02-03-provided-exercise.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/04-photos/02-03-provided-exercise)

- `README.md`
- `apps/node-api/src/app.mjs`
- `apps/react-web/src/main.jsx`
- `apps/react-web/src/style.css`
- `docs/IMPLEMENTATION.md`
- `package.json`
- `packages/offline-core/engine.js`
- `packages/offline-core/photos.js`
- `tests/fixtures/entrance-light.png`
- `tests/fixtures/over-12mp.png`
- `tests/photos-browser.cjs`
- `tests/shell-browser.cjs`

### 03. 04-preview-blocked

Real selection and Blob preview code; inherited image CSP deliberately blocks Blob images. Not final source.

[Read this change](03-04-preview-blocked.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/04-photos/03-04-preview-blocked)

- `apps/react-web/src/main.jsx`

### 04. 05-end

Exactc0af536 source: image-only Blob CSP permission; complete byte persistence and cleanup.

[Read this change](04-05-end.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/04-photos/04-05-end)

- `README.md`
- `apps/node-api/src/app.mjs`

## Check the finished result

For a separate finished copy:

```sh
git clone --branch node-react/04-photos-end https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-04-finished
cd fieldnotes-04-finished
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Stop your development servers first. Open http://127.0.0.1:54260. Part 1 proves online session persistence; offline reopening begins with Part 2. Read the feature-specific test commands in `docs/APP-README.md`. Tests that need a browser also need `npx playwright install chromium` and must be run one at a time because fixtures use fixed local ports.

The full [FEATURE.patch](FEATURE.patch) shows every source change from the original starter to the original reviewed finish. Original filmed refs are preserved as `node-react/04-photos-start-v0.1.3` and `node-react/04-photos-end-v0.1.2`. The friendly start/end branches add these guides and a repository README; application source stays byte-identical to the selected tutorial checkpoints.

Articles and YouTube videos become available on their scheduled release dates. This source is available now.
