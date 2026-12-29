# Lesson 03: detailed coding notes

[Start here](README.md) for public-repository setup, ordered changes and final corrections. The scene notes below describe the recorded exercises; some intermediate states deliberately fail. The final step and finish branch contain the reviewed source.

# Part03 exact source-action contract

Frozen implementation: start95607433248c46bfdf3bb4816663ebe745790775, end94a6a191b3c4c8e84248b34596cd7d69e025d283. Named tags in checkpoints.json are the only checkpoint references. All edits happen in an isolated recording clone; normal app databases/browser profiles stay untouched. Script and diagnostic require independent review before capture. No voice, live-model response or manual-human typing is implied.

## Files and states

stages.json binds six complete trees.02-start is the previous shell.03-provided-exercise and04-submit-request-success deliberately resolve before transaction commit.05-transaction-complete is the historical90514cd transaction fix with stale notices.06-notice-exercise supplies updated routing/tests/docs with session/save cleanup deliberately missing.07-end is exact94a6a19. No intermediate exercise is a finished release.

The complete shared helpers are provided rather than typed from nothing. Meaningful typed edits are the real React submit callback and both storage completion changes below. Every provided file is included in the archive; the learner can inspect the full engine, not only a screenshot. Backend code and request protections remain unchanged from the start.

## 01 — actual finished preview

Use a separate end checkout/origin and synthetic account only. Build and serve with Node, wait for real worker readiness, sign in, fill title/notes, show Unsaved changes, click Save, wait for Saved. Explicitly labeled genuine browser Offline emulation, reload and prove actual committed note text remains. Show Saved local workspace rather than a new server-verified identity. Reconnect using the same CDP network session if the native embedded browser needs controls reapplied; never override navigator.onLine in JavaScript. Ordinary learners use their browser's Network Offline UI.

## 02 — actual starter setup

From the extracted archive, clone source/offline-forms-kit.bundle into fieldnotes, switch --detach node-react/03-drafts-start-v0.1.0, create lesson-03-work, nvm use, node --version, npm ci, npm test and npm run build. Hold tests7/pass7/fail0 before separate build output. Serve only the owned fixture. Ordinary source port54260; any isolated capture override must be introduced visibly. Existing starter auth/shell works; draft UI is absent. Keep source paths bound to this clone, not the reference preview.

## 03 — supplied helpers

Add the changed files from03-provided-exercise, with explicit provided-paste captions. Shared offline-core package/workspace declarations and exact lockfile require npm ci. Inspect storage database/stores, compact summaries and engine's awaited save. Use script03’s settled definitions of transaction, original local owner, draft revision and storage quota before their first meaningful code/guard use. The shell cache and draft database are separate. Build only after the supplied sources exist; no invented progress display.

## 04 — real submit callback

In apps/react-web/src/main.jsx, replace the unique line:

```js
engine.notify('Exercise: connect submit to local save.');
```

with:

```js
run(() => engine.saveDraft());
```

The existing event.preventDefault stays. Do not mark Saved at click time. Show the explicit htmlFor/id Notes association and state.draft values. After the actual build, check the new worker, close only the owned app view for safe waiting-worker activation, reopen without clearing draft data, then sign in and show ordinary save/reload. Storage is still intentionally wrong. Opaque question/answer from script04 has reading time plus six complete quiet seconds.

## 05 — real failure, authored AI beat, typed correction

Show the labeled authored prompt/weak answer/follow-up from script and article. Execute from the clone:

```sh
node ../diagnostics/commit-proof.cjs
```

The diagnostic requires a real build, starts its own temporary Node/database/browser, observes request success and transaction abort, then prints actual displayed status/committed old notes/current new text. Against04 it exits1 because Saved is false evidence. Hold the actual output/test failure; extracting a compact view from the real saved log is allowed, fabricated output is not.

In packages/offline-core/storage.js type two real replacements: replace the supplied request=store.put plus request.onsuccess early resolver with plain store.put(value); replace tx.oncomplete's exercise noop with tx.oncomplete = () => resolve(value). Retain summary put, abort/error rejection, synchronous update callback and atomic owner/revision guards. These changes must produce storage bytes identical to05-transaction-complete.

Rebuild and rerun the identical diagnostic. It exits0 with actual Save failed — not saved, previously committed old notes and current new text preserved. The authored follow-up targets the request-versus-transaction mistake. Source evidence commit-boundary-rehearsal.json binds both actual outcomes; recorded output must be separately checked.

## 06 — actual offline local save

Own built fixture, complete source, real login and readiness. Save initial report. Genuine offline reload, change notes, Save and wait for commit, offline reload again, compare restored text. Scroll actual browser so save/session status and text are fully visible rather than clipped. Reconnect/Check server session while retaining a dirty edit. No fake HTTP status for network failure. Local identity is not server authorization or encrypted storage.

## 06b — real status failure and typed cleanup

Run node ../diagnostics/notice-proof.cjs against the built05 state and hold the actual failing result: checked server user, unchanged dirty edit, obsolete connection warning. Label its separate automated browser. Paste the complete provided06 engine, drafts browser tests, README and implementation docs. The engine includes explicit transient notice origins; define origin versus account owner before use. Type only the missing clearSessionFailure body and conditional successful-save cleanup from07-end. Session recovery clears session/connection errors and only a verified login resolves login guidance. Save clears only save guidance. Preserve quota/conflict warnings during session checks and connection errors during local saves. Deferred logout completion resolves its own guidance while bad credentials remain visible.

Build and safely update the owned shell without deleting IndexedDB, rerun the identical notice diagnostic and show actual PASS plus preserved dirty text. Repeat actual native offline reload/reconnect and show full current notice. Full final tests add session/save/logout regression cases. Compare the typed engine bytes exactly to07-end before source delivery proof.

## 07 — provided actual edge suites

Inspect relevant supplied tests then execute npm run test:browser, npm run test:browser:storage and npm run test:browser:shell sequentially. Read their actual .local/draft-proof, storage-proof and shell-proof results. Name automated tab/error/migration operations honestly; do not present the saved JSON as manually filmed interactions. Define revision/conflict/copy, sign-out preserve/lock/deferred revocation and original-owner restriction. Use script07’s prior definition of database schema version versus draft revision and an old connection blocking the upgrade, then explain retry after closing that tab versus continuing denial. Only assert cases actually present/passing; do not claim exhaustive device/concurrency/scale certification.

## 08 — exact source and fresh recovery

Stage all intended source/new files (runtime overrides remain ignored); show actual start diff and git diff --cached --exit-code node-react/03-drafts-end-v0.1.3. It must be empty and exit0. Clone the supplied bundle again into a separate owned fresh directory, select end tag, npm ci, npm test, hold seven-pass summary, then npm run build and hold its success. Use a dedicated terminal or absolute cwd; a prior terminal's working directory must not redirect this proof.

Closing opaque question/answer and five next checks follow script08. No earlier answer is visible during six quiet thinking seconds. Exact encoded timing/legibility/source paths and actual Studio playback must be reviewed after assembly. A source-script pass is not owner approval or publication.
