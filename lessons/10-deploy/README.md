# 10. Run and recover over HTTPS

[All lessons](../../README.md) · [Video and article](https://kodekombat.com/posts/pwa-local-https-deployment-verification) · [Feature diff](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/10-deploy-start-v0.1.2...node-react/10-deploy-end-v0.1.2)

## Start here

```sh
git clone --branch node-react/10-deploy-start https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-10
cd fieldnotes-10
git switch -c my-lesson-10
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
git show --stat steps/10-deploy/01-02-start
git show steps/10-deploy/01-02-start -- apps packages
```

Save your edits in your own branch before trying another checkpoint. To try a step without disturbing your work, open it in a separate directory:

```sh
git worktree add --detach ../lesson-10-step steps/10-deploy/01-02-start
```

Run `npm ci` in that directory. Use only one running demo at a time; stop the earlier API and frontend terminals before opening another checkpoint.

### 01. 02-start

Complete single-original-account offline form/photo queue, retries, dashboard and renewed-login recovery; production deployment helpers not yet included.

[Read this change](01-02-start.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/10-deploy/01-02-start)

- No file changes; this is the initial inspection state.

### 02. 03-provided-exercise

Complete production/runtime/HTTPS/provisioning/backup/controller/tests supplied; deliberately omits explicit production database-path requirement and copies only database on restore, not the stable session secret. Not release source.

[Read this change](02-03-provided-exercise.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/10-deploy/02-03-provided-exercise)

- `DEPLOYMENT.md`
- `README.md`
- `apps/node-api/scripts/create-user.mjs`
- `apps/node-api/scripts/recovery.mjs`
- `apps/node-api/src/app.mjs`
- `apps/node-api/src/config.mjs`
- `apps/node-api/src/database.mjs`
- `apps/node-api/src/server.mjs`
- `apps/node-api/test/deployment.test.mjs`
- `apps/react-web/src/main.jsx`
- `package.json`
- `scripts/https-lab.cjs`
- `tests/deployment-https-browser.cjs`
- `tests/lab-lifecycle.test.cjs`
- `tests/shell-browser.cjs`

### 03. 04-explicit-storage

Missing production database path now rejected; restore still deliberately omits its stable session secret.

[Read this change](03-04-explicit-storage.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/10-deploy/03-04-explicit-storage)

- `apps/node-api/src/config.mjs`

### 04. 05-end

Exact reviewed complete runtime/private storage/real HTTPS test and checked non-overwriting database-plus-secret recovery; temporary hostname is not durable hosting.

[Read this change](04-05-end.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/10-deploy/04-05-end)

- `README.md`
- `apps/node-api/scripts/recovery.mjs`

## Check the finished result

For a separate finished copy:

```sh
git clone --branch node-react/10-deploy-end https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-10-finished
cd fieldnotes-10-finished
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Stop your development servers first. Open http://127.0.0.1:54260. Part 1 proves online session persistence; offline reopening begins with Part 2. Read the feature-specific test commands in `docs/APP-README.md`. Tests that need a browser also need `npx playwright install chromium` and must be run one at a time because fixtures use fixed local ports.

The full [FEATURE.patch](FEATURE.patch) shows every source change from the original starter to the original reviewed finish. Original filmed refs are preserved as `node-react/10-deploy-start-v0.1.2` and `node-react/10-deploy-end-v0.1.2`. The friendly start/end branches add these guides and a repository README; application source stays byte-identical to the selected tutorial checkpoints.

Articles and YouTube videos become available on their scheduled release dates. This source is available now.
