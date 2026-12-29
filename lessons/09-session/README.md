# 09. Recover an expired session

[All lessons](../../README.md) · [Video and article](https://kodekombat.com/posts/pwa-expired-session-sync-recovery) · [Feature diff](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/09-session-start-v0.1.2...node-react/09-session-end-v0.1.2)

## Start here

```sh
git clone --branch node-react/09-session-start https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-09
cd fieldnotes-09
git switch -c my-lesson-09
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
git show --stat steps/09-session/01-02-start
git show steps/09-session/01-02-start -- apps packages
```

Save your edits in your own branch before trying another checkpoint. To try a step without disturbing your work, open it in a separate directory:

```sh
git worktree add --detach ../lesson-09-step steps/09-session/01-02-start
```

Run `npm ci` in that directory. Use only one running demo at a time; stop the earlier API and frontend terminals before opening another checkpoint.

### 01. 02-start

Complete manual/automatic immutable outbox and sync dashboard; no short-access renewal or login resumption yet.

[Read this change](01-02-start.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/09-session/01-02-start)

- No file changes; this is the initial inspection state.

### 02. 03-provided-exercise

Complete supplied short-access API, renewal/resumption helpers and tests; client omits bounded renewal dispatch and original-owner auth-row resumption call.

[Read this change](02-03-provided-exercise.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/09-session/02-03-provided-exercise)

- `README.md`
- `apps/node-api/src/app.mjs`
- `apps/node-api/test/auth.test.mjs`
- `apps/react-web/src/main.jsx`
- `docs/IMPLEMENTATION.md`
- `package.json`
- `packages/contracts/README.md`
- `packages/offline-core/engine.js`
- `tests/drafts-browser.cjs`
- `tests/retries-browser.cjs`
- `tests/session-notice-browser.mjs`
- `tests/session-recovery-browser.cjs`
- `tests/session-security-browser.mjs`
- `tests/shell-browser.cjs`

### 03. 04-renew-access

Bounded shared renewal and same-request replay fixed; original-owner login still deliberately leaves auth rows stopped.

[Read this change](03-04-renew-access.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/09-session/03-04-renew-access)

- `packages/offline-core/engine.js`

### 04. 05-end

Exact reviewed server access renewal and scoped original-owner auth resumption with current notice recovery.

[Read this change](04-05-end.patch) · [Browse complete files](https://github.com/kode-kombat/offline-forms-pwa/tree/steps/09-session/04-05-end)

- `README.md`
- `packages/offline-core/engine.js`

## Check the finished result

For a separate finished copy:

```sh
git clone --branch node-react/09-session-end https://github.com/kode-kombat/offline-forms-pwa.git fieldnotes-09-finished
cd fieldnotes-09-finished
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Stop your development servers first. Open http://127.0.0.1:54260. Part 1 proves online session persistence; offline reopening begins with Part 2. Read the feature-specific test commands in `docs/APP-README.md`. Tests that need a browser also need `npx playwright install chromium` and must be run one at a time because fixtures use fixed local ports.

The full [FEATURE.patch](FEATURE.patch) shows every source change from the original starter to the original reviewed finish. Original filmed refs are preserved as `node-react/09-session-start-v0.1.2` and `node-react/09-session-end-v0.1.2`. The friendly start/end branches add these guides and a repository README; application source stays byte-identical to the selected tutorial checkpoints.

Articles and YouTube videos become available on their scheduled release dates. This source is available now.
