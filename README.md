> Corrected checkpoint: `node-react/05-references-end-v0.1.2`. Follow the revised archive START-HERE. Earlier filming commit/count references below describe historical captures; the current source manifest and new tag identify this delivery. Pending draft Open now protects the editor and rechecks the saved account. Run `npm run test:browser:navigation`; see NAVIGATION-SAFETY.md.

# Part05 — Prepare dependent form choices for offline work

Local Node/Express + React/Vite source checkpoint, tag node-react/05-references-end-v0.1.2, with bounded independent technical revision3 PASS. Start c0af536a52bc516f5c5be6dedccf215dc9263924/tag node-react/05-references-start-v0.1.2 includes complete login, public offline shell and committed text/photo drafts. Final source/tag and technical review are separate from delivery, article and recorded-media work; no completed Part05 video or deployment is claimed.

## Run

Use Node22.19.x/npm, Git and Chrome. The demonstrated macOS setup assumes an installed nvm.

```sh
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Open http://127.0.0.1:54260 in a disposable browser profile. Fictional tester Holmes uses public synthetic password community-demo-2026. Watson uses the same demonstration password for wrong-owner checks. Never reuse these credentials or expose the seeded server publicly.

For online development use SEED_DEMO=1 npm run dev:api and npm run dev:web in separate terminals, then http://127.0.0.1:54261. The explicit Vite proxy keeps changeOrigin:false so Host/Origin protections agree. Development mode does not register the worker. Verify offline behavior against the actual built Node-served app.

## Prepare and use the lists

1. Connected, wait for Ready for offline reopening on this device, then sign in. Download reference lists explicitly. The public interface's readiness does not prove that form choices have been downloaded.
2. The protected /api/lookups response supplies version, locations with dependent room names, and categories. The client validates the shape and duplicates, strips unrelated response fields and commits only those domain values plus local owner/time metadata. It never caches session credentials or whole API responses.
3. Location/Category stay unavailable until a committed list exists; Room depends on the chosen Location. You can still save incomplete text/photo drafts before preparing choices.
4. Choose Community hall/Kitchen/Lighting, Save draft, disconnect genuinely and reload. The saved lists and committed draft reopen on this browser origin. Saved local workspace is not a new server authorization.
5. Choosing a different Location clears Room as an explicit edit. Refreshing lists never silently edits the draft. If a new list removes a saved choice, the UI retains its value, labels it unavailable and asks for replacement before a later submission.
6. The saved version/time is visible. After24hours a refresh reminder appears; cached choices still work. A device-clock mismatch gets a separate clock hint. Time/version display is not proof that choices remain valid on a server.
7. A failed/offline/malformed/quota refresh retains the last committed lists and current dirty text. A real successful retry commits the new list and resolves its reference guidance. Checking the session must not erase a reference-refresh error.
8. The reference write checks the original local owner and unlocked flag in the same transaction as its write. A concurrent lock cannot let a late network response update a locked workspace. Signing out hides the choices; original-owner login can reopen them. This is a single-account app rule, not encryption or protection from someone controlling the profile.

## Verify

```sh
npm run test:browser:references
npm run test:browser:photos
npm run test:browser
npm run test:browser:storage
npm run test:browser:shell
```

These are actual isolated temporary API/browser/database journeys at390/1440, not physical-phone/Safari certification. The reference suite covers offline dependent choices and parent reset, explicit incomplete draft saves, failed refresh/malformed data/quota retry, stale timestamps, removed-choice preservation, no reference payload in compact draft summaries, concurrent logout during download and wrong-account isolation. Other suites retain the earlier photo/draft/storage/shell boundaries. Test output lives under ignored .local.

Lists are keyed in records and intentionally omitted from record_summaries; draft-list refreshes do not clone all lookup payloads. The API fixture is static and versioned, with at most500locations and100rooms/categories in the accepted client shape. This is not arbitrary-scale or hostile-response-memory certification. Saved lists may become outdated; later form submission must be checked by the server again.

## Storage and image boundaries

Explicit Save commits text and actual photo bytes together. Selection/removal is unsaved until transaction completion. The app accepts four JPEG/PNG/WebP photos,2MiB each,6MiB total,12MP each after decode. It does not resize, strip metadata, support HEIC/camera matrices, encrypt data or upload forms. Original bytes can retain metadata.

Public shell Cache Storage and browser IndexedDB are different. APIs remain network-only; reference data is explicitly stored by the application rather than added to the worker cache. Updates must preserve IndexedDB. The ignored API SQLite/session secret is also separate from browser drafts. Never clear useful data to make a test pass. Local save is not an external backup or proof of server delivery. Multi-account switching, later queue/retry features and other editions remain separate work in the single planned collection.

Independent review caught and corrected a false server-verified label after401, hidden retained values when lists are missing, a stale render clock producing a false warning, and obsolete reference guidance after another tab refreshed. The sign-in legend now distinguishes verifying a server session from unlocking a local workspace. Readable wrapping values supplement disabled controls on narrow screens. The actual reference command runs base16 plus recovery9 checks at both viewport widths; inherited photo/draft/storage/shell checks also pass. These remain bounded automated checks, not owner approval or whole-product completion.
