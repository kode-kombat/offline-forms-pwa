# 01. Persistent login

[All lessons](../../README.md) · [Video and article](https://kodekombat.com/posts/pwa-persistent-login-node) · [Feature diff](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/01-auth-start-v0.1.0...node-react/01-auth-end-v0.1.1)

## Start here

```sh
git clone --branch node-react/01-auth-start https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-01
cd fieldnotes-01
git switch -c my-lesson-01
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
git show --stat steps/01-auth/01-04-packages
git show steps/01-auth/01-04-packages -- apps packages
```

Save your edits in your own branch before trying another checkpoint. To try a step without disturbing your work, open it in a separate directory:

```sh
git worktree add --detach ../lesson-01-step steps/01-auth/01-04-packages
```

Run `npm ci` in that directory. Use only one running demo at a time; stop the earlier API and frontend terminals before opening another checkpoint.

### 01. 04-packages

Supplied complete file paste

[Read this change](01-04-packages.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/01-auth/01-04-packages)

- `apps/node-api/package.json`
- `apps/node-api/src/database.mjs`
- `apps/node-api/src/server.mjs`
- `package-lock.json`
- `package.json`

### 02. 05-session

Meaningful typed blocks; complete file supplied for comparison

[Read this change](02-05-session.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/01-auth/02-05-session)

- `apps/node-api/src/app.mjs`

### 03. 06-login-protection

Meaningful typed blocks; complete file supplied for comparison

[Read this change](03-06-login-protection.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/01-auth/03-06-login-protection)

- `apps/node-api/src/app.mjs`

### 04. 07a-react-markup

Supplied complete file paste

[Read this change](04-07a-react-markup.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/01-auth/04-07a-react-markup)

- `apps/react-web/src/main.jsx`
- `apps/react-web/src/style.css`

### 05. 07b-restore

Meaningful typed blocks; complete file supplied for comparison

[Read this change](05-07b-restore.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/01-auth/05-07b-restore)

- `apps/react-web/src/main.jsx`

### 06. 07c-submit

Meaningful typed blocks; complete file supplied for comparison

[Read this change](06-07c-submit.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/01-auth/06-07c-submit)

- `apps/react-web/src/main.jsx`

### 07. 07d-dev-proxy

Real observed dev-mode origin mismatch, preserve frontend Host with explicit changeOrigin:false; protections remain enabled.

[Read this change](07-07d-dev-proxy.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/01-auth/07-07d-dev-proxy)

- `apps/react-web/vite.config.js`

### 08. 08-logout

Meaningful typed blocks; complete file supplied for comparison

[Read this change](08-08-logout.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/01-auth/08-08-logout)

- `apps/node-api/src/app.mjs`
- `apps/react-web/src/main.jsx`

### 09. 10-tests-docs

Supplied complete file paste

[Read this change](09-10-tests-docs.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/01-auth/09-10-tests-docs)

- `README.md`
- `apps/node-api/test/auth.test.mjs`
- `apps/node-api/test/health.test.mjs`
- `docs/IMPLEMENTATION.md`

## Check the finished result

For a separate finished copy:

```sh
git clone --branch node-react/01-auth-end https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-01-finished
cd fieldnotes-01-finished
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Stop your development servers first. Open http://127.0.0.1:54260. Part 1 proves online session persistence; offline reopening begins with Part 2. Read the feature-specific test commands in `docs/APP-README.md`. Tests that need a browser also need `npx playwright install chromium` and must be run one at a time because fixtures use fixed local ports.

The full [FEATURE.patch](FEATURE.patch) shows every source change from the original starter to the original reviewed finish. Original filmed refs are preserved as `node-react/01-auth-start-v0.1.0` and `node-react/01-auth-end-v0.1.1`. The friendly start/end branches add these guides and a repository README; application source stays byte-identical to the selected tutorial checkpoints.

Articles and YouTube videos become available on their scheduled release dates. This source is available now.
