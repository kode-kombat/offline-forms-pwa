> Corrected checkpoint: `node-react/10-deploy-end-v0.1.1`. Follow the revised archive START-HERE. Earlier filming commit/count references below describe historical captures; the current source manifest and new tag identify this delivery. Pending draft Open now protects the editor and rechecks the saved account. Run `npm run test:browser:navigation`; see NAVIGATION-SAFETY.md.

# Part10 — Run, restart and recover the Node/React PWA

Complete Node22.19/Express5 + React19/Vite8 source includes earlier login, offline shell, local text/photo drafts, protected dependent lists, immutable outbox, retries, manual dashboard and session recovery. Previous episodes and purchases are optional. One original local account; account switching belongs to the same planned collection and remains separate implementation work.

Read [DEPLOYMENT.md](DEPLOYMENT.md) for executable local and actual temporary HTTPS setup, private account provisioning, runtime boundaries and non-overwriting online SQLite/session-secret recovery. `npm run demo:https` starts only its owned temporary synthetic service; `npm run test:deployment:https` verifies actual trusted TLS, offline photo data, process restart and fresh-directory recovery. Default new-tunnel mode needs the official cloudflared CLI and Internet access. An existing configured HTTPS proxy can be reused without that CLI. A temporary hostname is not production hosting; local browser data does not transfer automatically to a new origin.

```sh
nvm use
npm ci
npm test
npm run test:scheduler
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Ordinary localhost is http://127.0.0.1:54260; fictional Holmes / community-demo-2026 is disposable localhost-only data. Never seed that password publicly. Production mode refuses it. The complete Node/React implementation is included here; alternative backend/frontend editions and multiple-account collection work remain unfinished.

Download lists while connected, wait for public offline readiness, fill a valid title/location/room/category and optionally attach original test image bytes. Queue explicitly freezes that accepted draft revision/operation ID and opens a separate editor. Saving a draft alone does not queue or send it.

Automatic sync is enabled by default for queued forms while this app can run. The original server account must be checked. A background send does not disable your separate draft editor. A timer is opportunistic: browsers/phones can suspend or close pages; reopening reconciles persisted due dates and expired leases. No closed-phone or precise background timing guarantee.

Retryable failures preserve immutable owner/ID/form/photo bytes and store a concrete nextAttemptAt in IndexedDB. Exponential backoff starts around5seconds, adds jitter and caps the client-generated delay at15minutes. Valid server Retry-After seconds/HTTP-date can require a longer wait; manual Send also respects that minimum. Manual Send may bypass an ordinary client-generated backoff. Deadlines use the device clock; they are not server authority.

A two-minute original-owner lease coordinates views; server owner/operation uniqueness is final duplicate protection. If a page disappears after the server accepted, reopening retries the same ID after its lease expires and recovers the existing receipt. Sent requires local receipt transaction completion. Unreadable responses remain unconfirmed. Queue lists use compact summaries rather than reading all image bytes.

Use the Automatic sync checkbox to persist pause/resume. The preference shows Saving until its transaction commits and rolls back visibly on failure. Pause prevents the next automatic lease; an already-started request may finish. Another view's stored pause is checked in the same IndexedDB transaction as an automatic claim, even if its message was missed. Manual Send remains available when paused.

401/owner failures stop a row in auth;422/409/413 block it. Automatic retry does not repeatedly submit terminal rows. Original-owner login makes auth snapshots eligible again; automatic mode resumes them while Pause continues to honor explicit manual control. Rejected contents need a new corrected draft/ID. Do not change a frozen retry body or remove original history.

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
