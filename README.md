> Corrected checkpoint: `node-react/04-photos-start-v0.1.2`. Follow the revised archive START-HERE. Earlier filming commit/count references below describe historical captures; the current source manifest and new tag identify this delivery. Pending draft Open now protects the editor and rechecks the saved account. Run `npm run test:browser:navigation`; see NAVIGATION-SAFETY.md.

# Part03 — Save and reopen drafts offline

This standalone Node/Express + React/Vite checkpoint includes completed login and offline-shell code. Start: node-react/03-drafts-start-v0.1.0 at95607433248c46bfdf3bb4816663ebe745790775. Finished feature tag: node-react/03-drafts-end-v0.1.2. The supplied checkpoint manifest records its exact commit.

## Run it

Use Node22.19.x and npm from that runtime. From this repository root:

```sh
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Open http://127.0.0.1:54260. The fictional localhost test account is Holmes / community-demo-2026. Watson uses the same demonstration password for wrong-account rejection. These are public synthetic fixtures: never reuse their passwords or expose a seeded development server publicly.

Use a disposable browser profile and a separate origin when comparing checkpoints. The ignored .local directory holds the API database, session secret and test output. Do not delete useful local data to make a test pass. Browser drafts live in that browser profile's IndexedDB, not the API database.

For edits, run SEED_DEMO=1 npm run dev:api and npm run dev:web in two terminals. Open http://127.0.0.1:54261. The explicit Vite proxy retains changeOrigin:false so Host matches browser Origin; keep origin/CSRF checks. Development mode does not register the worker: use the built, Node-served app for offline tests.

## Try the feature

1. Connected, wait for Ready for offline reopening on this device, then sign in as Holmes. The workspace identifies a server-checked session.
2. Enter a title and notes. Typing shows Unsaved changes. Press Save draft and wait for Saved on this device: only a committed IndexedDB transaction earns that status.
3. Set browser Network to Offline and reload. The interface and locally unlocked workspace reopen. Saved local workspace does not prove current server authorization. Last committed notes remain.
4. Change notes offline, save and reload again. Committed changes remain. /api/session fails without a connection; private API responses never enter the shell cache.
5. Reconnect and Check server session. A valid session is checked without replacing unsaved form text. If expired, sign in to the same account; saved drafts stay on the device.
6. Edit the same draft in two tabs and save the first. Saving the older revision in the second fails without overwriting the first. Save separate copy preserves the second tab's text under a new ID.
7. Sign out and lock saves dirty text first. A failed save stops sign-out and retains text. Local locking hides the workspace. Offline server logout stays pending until reconnect or Retry server sign-out succeeds. Reopening stays locked; sign in as the original account to unlock its drafts.
8. Try Watson after Holmes claimed this workspace. The single-account edition rejects ownership transfer. Multiple-account switching is a separate planned feature.

Saved drafts shows20 matching summaries at a time, search and Show more drafts. Opening a draft loads full notes. New/open actions refuse to discard dirty edits: save first. Native page-leaving warnings are reminders, not backups.

## Persistence and limits

packages/offline-core/storage.js stores drafts and compact summaries in IndexedDB. change() writes both atomically and resolves on transaction completion, not individual request success. Save errors retain dirty text and allow retry. After a quota error, keep the page open and copy text before clearing data or leaving.

engine.js separates local save status from server-session status. The stored original owner and local lock associate work with an account; they are not a password, token, encryption or a security boundary against someone controlling the browser profile. Login/logout serialize across tabs using Web Locks, with an IndexedDB lease fallback. Revision checks stop stale overwrites. A tab observing another tab's lock attempts a separate emergency copy of dirty text before hiding; a failure keeps the text visible with a warning.

The public-only generated worker excludes /api, /api/*, other origins and non-GET requests. Updates wait for existing clients, then remove only older shell caches; this does not delete IndexedDB drafts. The manifest and192/512 icons support installation on HTTPS or localhost where available. Browser installation menus and storage lifetimes vary.

This feature stores text drafts only: no uploads, photos, dependent dropdown caching, submission queue or background retries yet. Clearing browser data, eviction or losing the device can remove local-only drafts. This is not public hosting or physical-phone/Safari certification.

## Verify it

```sh
npm test
npm run test:browser
npm run test:browser:shell
npm run test:browser:storage
```

Install Chrome first, or use PWA_BROWSER=chromium with Playwright Chromium installed. Tests use temporary origins/databases; they do not clear ordinary app data. They build the real app, run Chrome390/1440 and write ignored .local/draft-proof and .local/shell-proof evidence. The shell suite rebuilds a version to check waiting updates and missing-asset recovery.

Draft checks cover committed reload, offline saves, dirty text during session checks, quota rejection, request success followed by abort, stale-tab conflict/copy, logout preservation/locking and wrong-account rejection. The storage suite also checks a transient database-opening denial with retry and existing notes preserved, a blocked version1 upgrade followed by close/retry, and a continuing denial without a false Saved status. Independent technical revision5 passes the bounded source behavior; video, public deployment and owner review are separate.

One planned product contains every approved edition, including separate full-stack Next.js and C# Razor Pages. Public code does not require a separate starter purchase. Pricing, licensing, publication and deployment remain separate decisions.

## Clear recovered session errors without hiding save errors

A failed session check marks server identity unverified and remembers the notice from that check. A later successful check replaces that notice only if it is still the current message. An intervening quota/conflict warning must remain visible; a recovered network does not mean a failed local save was accepted. Tests cover offline and HTTP503 recovery plus retained quota/save-failed warnings. The earlier v0.1.0 tag remains immutable historical source with the stale-notice flaw.
