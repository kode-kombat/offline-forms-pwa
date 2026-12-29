# 10. Run and recover over HTTPS — file-by-file guide

[Setup and ordered changes](README.md) · [Starter](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/10-deploy-start) · [Finished code](https://github.com/kode-kombat/offline-forms-pwa/tree/node-react/10-deploy-end-v0.1.2)

Start with this lesson’s README. Keep its numbered changes beside your editor. Each change links to a patch and a complete source checkpoint; do one change, inspect the browser, then continue. You do not need private recording tools, rehearsal diagnostics or any purchase.

The reviewed finish is `node-react/10-deploy-end-v0.1.2` at `26af4a2c18d0752357dfe38a4fea867a68b25f42`. The immutable start is `node-react/10-deploy-start-v0.1.2`. Use the final correction step in the ordered guide even if an earlier exercise appears to work: intermediate exercise states deliberately contain bugs and can predate the navigation-safety correction.

## What to implement and why

### 1. Make production storage explicit

Open [`apps/node-api/src/config.mjs`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/10-deploy-end-v0.1.2/apps/node-api/src/config.mjs).

Read runtime configuration separately from the demo startup. Production needs explicit persistent storage and a private stable session secret. Local seeded credentials are a disposable fixture and must not be exposed through a public deployment.

### 2. Restore the matching database and secret

Open [`apps/node-api/scripts/recovery.mjs`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/10-deploy-end-v0.1.2/apps/node-api/scripts/recovery.mjs).

Use the provided non-overwriting recovery commands. Back up SQLite correctly, including data currently in the WAL, and preserve its matching session secret. Restoring only the database cannot preserve the intended existing session-cookie behavior.

### 3. Test a real HTTPS origin

Open [`scripts/https-lab.cjs`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/10-deploy-end-v0.1.2/scripts/https-lab.cjs).

The local HTTPS exercise owns its temporary server and data. A temporary hostname is a test endpoint, not durable production hosting. Browser IndexedDB and service-worker state belong to an origin; a different hostname or port does not inherit local drafts.

### 4. Follow the deployment and recovery procedure

Open [`DEPLOYMENT.md`](https://github.com/kode-kombat/offline-forms-pwa/blob/node-react/10-deploy-end-v0.1.2/DEPLOYMENT.md).

Use the documented account provisioning, proxy/TLS and storage requirements. Keep passwords and secret files out of Git and screenshots. Verify a same-origin reload, a process restart and a fresh-directory server restore; browser-local data is a separate recovery concern.

## Check the result before continuing

Run the lifecycle and HTTPS exercises from DEPLOYMENT.md. Verify private account provisioning, restart, database/secret recovery and offline behavior on the same origin. Do not treat a temporary test tunnel as a hosted production service.

From the finished checkpoint, run:

```sh
npm ci
npm test
npm run build
npx playwright install chrome
npm run test:lab:lifecycle
npm run test:deployment:https
npm run test:browser:navigation
```

Run browser fixtures sequentially after stopping your manual demo. The fixtures use their own test data and servers. HTTPS tests have the additional prerequisites explained in DEPLOYMENT.md; they are not a replacement for a real production deployment.

## Read the code without keeping up with typing

Open [FEATURE.patch](FEATURE.patch) for the entire lesson, or one numbered patch from the setup guide for a smaller change. The complete-file links show the surrounding imports, functions and event handlers. Keep your edits on your own branch, and use a separate worktree if you want to inspect a different checkpoint without disturbing them.
