> Corrected checkpoint: `node-react/07-retries-end-v0.1.1`. Follow the revised archive START-HERE. Earlier filming commit/count references below describe historical captures; the current source manifest and new tag identify this delivery. Pending draft Open now protects the editor and rechecks the saved account. Run `npm run test:browser:navigation`; see NAVIGATION-SAFETY.md.

# Part07 — Retry frozen offline forms after reopening

Node22.19/Express5 + React19/Vite8. Starts from the reviewed manual outbox0037b6f. This source adds saved retry deadlines, automatic delivery while the page can run, persisted pause/resume and Retry-After handling. The45file source passed bounded independent local technical review. Source delivery, teaching/movie, hosting and the full collection are separate checks. Other collection editions are unfinished.

```sh
nvm use
npm ci
npm test
npm run test:scheduler
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Open http://127.0.0.1:54260 or set a separate available PORT. Synthetic localhost Holmes / community-demo-2026 is a disposable fixture; never seed these credentials publicly. Full workspace npm ci is required. Normal server passes no transport-failure hook. Earlier auth, public offline shell, text/photo drafts and protected dependent references are included; no previous videos or purchase required.

Download lists while connected, wait for public offline readiness, fill a valid title/location/room/category and optionally attach original test image bytes. Queue explicitly freezes that accepted draft revision/operation ID and opens a separate editor. Saving a draft alone does not queue or send it.

Automatic sync is enabled by default for queued forms while this app can run. The original server account must be checked. A background send does not disable your separate draft editor. A timer is opportunistic: browsers/phones can suspend or close pages; reopening reconciles persisted due dates and expired leases. No closed-phone or precise background timing guarantee.

Retryable failures preserve immutable owner/ID/form/photo bytes and store a concrete nextAttemptAt in IndexedDB. Exponential backoff starts around5seconds, adds jitter and caps the client-generated delay at15minutes. Valid server Retry-After seconds/HTTP-date can require a longer wait; manual Send also respects that minimum. Manual Send may bypass an ordinary client-generated backoff. Deadlines use the device clock; they are not server authority.

A two-minute original-owner lease coordinates views; server owner/operation uniqueness is final duplicate protection. If a page disappears after the server accepted, reopening retries the same ID after its lease expires and recovers the existing receipt. Sent requires local receipt transaction completion. Unreadable responses remain unconfirmed. Queue lists use compact summaries rather than reading all image bytes.

Use the Automatic sync checkbox to persist pause/resume. The preference shows Saving until its transaction commits and rolls back visibly on failure. Pause prevents the next automatic lease; an already-started request may finish. Another view's stored pause is checked in the same IndexedDB transaction as an automatic claim, even if its message was missed. Manual Send remains available when paused.

401/owner failures stop a row in auth;422/409/413 block it. Automatic retry does not repeatedly submit terminal rows. In this checkpoint an auth row remains manual after original-owner login; later renewed-session recovery adds automatic resumption. Rejected contents need a new corrected draft/ID. Do not change a frozen retry body or remove original history.

Background receipt/error guidance preserves unrelated save failures. Error details and next eligible automatic time stay on the affected row; preference persistence has its own status. Failed draft saves must stay open with text intact. Browser data can be removed/evicted; it is not an external backup or local encryption.

```sh
npm run test:browser:retries
npm run test:browser:outbox
npm run test:browser:references
npm run test:browser:photos
npm run test:browser
npm run test:browser:storage
npm run test:browser:shell
```

Current author retry journeys cover automatic first send, real503/Retry-After minimum, exact deadline across reload, original-ID duplicate recovery, editable dirty draft during held delivery, failed-save warning preservation, persisted pause and failed preference commit, auth/validation stops, accepted abandoned lease and two views. Manual-outbox journeys use the real persisted pause to retain earlier feature coverage. These are actual disposable local Chrome390/1440 fixtures, not physical-device/Safari/exhaustive event-order certification. The technical review is bounded to the exact source and its documented fixtures; it is not owner approval.

Images remain original bytes/metadata:4 JPEG/PNG/WebP,2MiB each,6MiB total,12MP each; server validates actual decode and rejects animated/multi-page inputs. Transport is bounded JSON/base64 with atomic SQLite report/photo writes, not resumable multipart. Real HTTPS/persistent-server deployment and other product editions are later work. No owner, narration or publication approval.
