# 02. Reopen the app offline

[All lessons](../../README.md) · [Video and article](https://kodekombat.com/posts/pwa-offline-app-shell) · [Feature diff](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/02-shell-start-v0.1.0...node-react/02-shell-end-v0.1.3)

## Start here

```sh
git clone --branch node-react/02-shell-start https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-02
cd fieldnotes-02
git switch -c my-lesson-02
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
git show --stat steps/02-shell/01-02-start
git show steps/02-shell/01-02-start -- apps packages
```

Save your edits in your own branch before trying another checkpoint. To try a step without disturbing your work, open it in a separate directory:

```sh
git worktree add --detach ../lesson-02-step steps/02-shell/01-02-start
```

Run `npm ci` in that directory. Use only one running demo at a time; stop the earlier API and frontend terminals before opening another checkpoint.

### 01. 02-start

Working complete login from Part01; no shell feature yet.

[Read this change](01-02-start.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/02-shell/01-02-start)

- No file changes; this is the initial inspection state.

### 02. 04-build-scaffold

Provided build/install asset scaffold; worker has no handlers and is not yet registered.

[Read this change](02-04-build-scaffold.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/02-shell/02-04-build-scaffold)

- `apps/react-web/index.html`
- `apps/react-web/public/icon-192.png`
- `apps/react-web/public/icon-512.png`
- `apps/react-web/public/manifest.webmanifest`
- `apps/react-web/vite.config.js`

### 03. 05-worker-handlers

Real install/activation/request handlers implemented; registration not yet added to UI.

[Read this change](03-05-worker-handlers.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/02-shell/03-05-worker-handlers)

- `apps/react-web/vite.config.js`

### 04. 06-registration-exercise

Readiness UI scaffold with explicit registration exercise; not a completed offline state.

[Read this change](04-06-registration-exercise.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/02-shell/04-06-registration-exercise)

- `apps/react-web/src/main.jsx`
- `apps/react-web/src/offline-shell.jsx`

### 05. 06-registration-complete

Actual offline shell works with valid assets; inherited broad static fallback remains a named failure exercise.

[Read this change](05-06-registration-complete.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/02-shell/05-06-registration-complete)

- `apps/react-web/src/main.jsx`
- `apps/react-web/src/offline-shell.jsx`

### 06. 07-static-resource-guard

Missing install files404; valid explicit HTML navigation still gets shell. Seven real API tests.

[Read this change](06-07-static-resource-guard.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/02-shell/06-07-static-resource-guard)

- `apps/node-api/src/app.mjs`
- `apps/node-api/test/static.test.mjs`

### 07. 08-end

Exact reviewed end, supplied browser tests and documentation.

[Read this change](07-08-end.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/02-shell/07-08-end)

- `README.md`
- `apps/react-web/vite.config.js`
- `docs/IMPLEMENTATION.md`
- `package-lock.json`
- `package.json`
- `tests/shell-browser.cjs`

## Check the finished result

For a separate finished copy:

```sh
git clone --branch node-react/02-shell-end https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-02-finished
cd fieldnotes-02-finished
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Stop your development servers first. Open http://127.0.0.1:54260. Part 1 proves online session persistence; offline reopening begins with Part 2. Read the feature-specific test commands in `docs/APP-README.md`. Tests that need a browser also need `npx playwright install chromium` and must be run one at a time because fixtures use fixed local ports.

The full [FEATURE.patch](FEATURE.patch) shows every source change from the original starter to the original reviewed finish. Original filmed refs are preserved as `node-react/02-shell-start-v0.1.0` and `node-react/02-shell-end-v0.1.3`. The friendly start/end branches add these guides and a repository README; application source stays byte-identical to the selected tutorial checkpoints.

Articles and YouTube videos become available on their scheduled release dates. This source is available now.
