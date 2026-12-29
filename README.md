> Current checkout: **Part 01 start**. This feature is intentionally unfinished. Follow its lesson guide.

# Offline Forms PWA — Node.js + React

Build an offline forms app with persistent login, local drafts and photos, cached dropdowns, an upload queue, automatic retries, manual sync, session recovery and HTTPS setup.

**Follow at your own pace.** Every lesson includes a starter, a finished application, ordered source checkpoints and readable diffs. The code is free to clone. This repository contains the Node.js/Express and React/Vite tutorial edition.

## Run the completed app

Install **Node 22.19.0**, npm and Git. These checkpoints use Node 22; another major version may not load their SQLite dependency.

```sh
git clone https://github.com/kode-kombat/offline-forms-pwa.git
cd offline-forms-pwa
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

If you do not use nvm, install Node 22.19.0 directly and skip `nvm use`. Open **http://127.0.0.1:54260**. The synthetic localhost account is **Holmes / community-demo-2026**. Stop with Ctrl-C. Keep the demo server local; the included seeded account is unsuitable for public hosting. Read [deployment and recovery](DEPLOYMENT.md) for private account provisioning, HTTPS and storage requirements.

## Pick a lesson

You can begin at any lesson's starter; its prerequisites are included. Open the written guide alongside your editor. Each numbered step links to exactly what changed and to the complete files at that point.

| Part | Guide | Start | Finish | Compare |
| --- | --- | --- | --- | --- |
| 01 | [Persistent login](lessons/01-auth/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/01-auth-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/01-auth-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/01-auth-start-v0.1.0...node-react/01-auth-end-v0.1.1) |
| 02 | [Reopen the app offline](lessons/02-shell/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/02-shell-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/02-shell-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/02-shell-start-v0.1.0...node-react/02-shell-end-v0.1.3) |
| 03 | [Save local form drafts](lessons/03-drafts/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/03-drafts-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/03-drafts-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/03-drafts-start-v0.1.0...node-react/03-drafts-end-v0.1.3) |
| 04 | [Attach photos offline](lessons/04-photos/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/04-photos-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/04-photos-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/04-photos-start-v0.1.3...node-react/04-photos-end-v0.1.2) |
| 05 | [Cache dropdown choices](lessons/05-references/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/05-references-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/05-references-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/05-references-start-v0.1.2...node-react/05-references-end-v0.1.2) |
| 06 | [Queue submissions without duplicates](lessons/06-outbox/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/06-outbox-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/06-outbox-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/06-outbox-start-v0.1.2...node-react/06-outbox-end-v0.1.2) |
| 07 | [Persist automatic retries](lessons/07-retries/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/07-retries-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/07-retries-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/07-retries-start-v0.1.2...node-react/07-retries-end-v0.1.2) |
| 08 | [Build a manual sync dashboard](lessons/08-sync/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/08-sync-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/08-sync-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/08-sync-start-v0.1.2...node-react/08-sync-end-v0.1.2) |
| 09 | [Recover an expired session](lessons/09-session/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/09-session-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/09-session-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/09-session-start-v0.1.2...node-react/09-session-end-v0.1.2) |
| 10 | [Run and recover over HTTPS](lessons/10-deploy/README.md) | [`start`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/10-deploy-start) | [`finish`](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/10-deploy-end) | [changes](https://github.com/kode-kombat/offline-forms-pwa/compare/node-react/10-deploy-start-v0.1.2...node-react/10-deploy-end-v0.1.2) |

For example, to work on saved drafts:

```sh
git switch node-react/03-drafts-start
git switch -c my-drafts-lesson
npm ci
npm test
```

Commit or stash your own changes before switching. Each checkpoint has its own dependency tree: run `npm ci` again after switching. Start a separate worktree if you want to keep another lesson open. Intermediate `steps/` tags include deliberately broken exercises; use a lesson's finish branch for the complete feature.

## Develop with the browser beside the editor

In terminal 1:

```sh
SEED_DEMO=1 npm run dev:api
```

In terminal 2:

```sh
npm run dev:web
```

Open http://127.0.0.1:54261. Keep the API running in the first terminal. The frontend development server is for editing; offline shell checks use a built app on port 54260. Use the same origin when testing saved browser data. Moving between localhost, 127.0.0.1, ports or a new HTTPS hostname creates a different browser data store.

## Tests and browser checks

```sh
npm test
npm run test:scheduler
npm run build
npx playwright install chromium
npm run test:browser:navigation
```

The final checkpoint also includes feature-specific browser tests listed in [the application notes](docs/APP-README.md) and `package.json`. Run them sequentially; they start their own temporary servers. Earlier checkpoints expose only the scripts for features present at that point. The public CI checks all twenty start/end checkpoints and the final browser navigation flow.

## What the offline behavior means

Save keeps a draft on this browser; **Queue** freezes a separate submission for upload. Images live in IndexedDB, not localStorage. Dropdown data must be downloaded while connected. Failed uploads retain their contents and show status/error details. A receipt, not an optimistic click, marks a form sent.

Automatic retries run when the app is allowed to execute. Phones can suspend or close pages; this project does not promise an exact timer or uploads while a phone is closed. On reopening, due rows are reconciled. Expired server authentication is renewed when possible; otherwise the original account signs in again and eligible queued forms resume. This tutorial edition uses one original account per browser installation. Multiple-account and other framework editions are outside this public repository.

The [video series](https://kodekombat.com/series/offline-forms-pwa) is scheduled for January 23–February 1, 2027. Companion articles and videos open on their release dates. Source is available now. The written guides and diffs let you stop at any change without matching the video's typing speed.

## Source checkpoints

[checkpoints.json](checkpoints.json) records every original commit, friendly branch and ordered step. Historical immutable tags from the videos are preserved. [docs/APP-README.md](docs/APP-README.md) contains the selected checkpoint's detailed application notes. [Navigation safety](NAVIGATION-SAFETY.md) explains how pending operations protect editor changes.

Copyright 2026 Kode Kombat. [MIT License](LICENSE).
