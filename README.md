> Corrected checkpoint: `node-react/07-retries-start-v0.1.1`. Follow the revised archive START-HERE. Earlier filming commit/count references below describe historical captures; the current source manifest and new tag identify this delivery. Pending draft Open now protects the editor and rechecks the saved account. Run `npm run test:browser:navigation`; see NAVIGATION-SAFETY.md.

# Part06 — Queue an immutable offline form and retry without duplicates

A standalone Node22.19/Express5 + React19/Vite8 checkpoint. Includes login, protected reference lists, public offline reopening and explicit text/photo draft saves from earlier parts. Node/React source passed bounded independent local technical review. Source delivery, teaching script, video and hosting are separate checks; no finished collection, other stack pairing or production-hosting claim.

```sh
nvm use
npm ci
npm test
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

Open http://127.0.0.1:54260. If running another local reference, use an available `PORT` and open that origin. Fictional localhost fixtures: Holmes or Watson / community-demo-2026. Never seed/reuse these passwords in public hosting. This public teaching app permits one original local account: signing out locks it; signing in as a different account does not transfer its saved data.

For separate development processes use `npm run dev:api` plus `npm run dev:web`; the Vite proxy preserves Host. For the built offline behaviour use the server above. Public shell readiness, committed reference choices, local draft status, cookie authority and confirmed upload receipts are separate states.

1. Sign in, wait for public offline readiness and Download reference lists.
2. Fill a title (at least3 characters), location/room/category and notes. Optionally choose the supplied original `tests/fixtures/entrance-light.png`. Save incomplete drafts whenever useful; photo selection/removal needs explicit save.
3. Disconnect with your browser's Network Offline controls in a disposable profile. Press **Queue immutable snapshot**. This saves then atomically converts the accepted original-owner draft revision into an outbox record with a stable operation ID and original image bytes. A new blank editor is separate from that frozen snapshot. Queueing is not sending.
4. Reload offline. The queued snapshot remains. Editing another draft cannot mutate it. Browser storage is not an external backup and may be evicted or cleared.
5. Reconnect, Check server session and press **Send <title>**. This checkpoint sends manually; it does not auto-send on login, online events, a timer or in a closed phone. After an expired session, sign in as the original owner and press Send again. Automatic retries and renewed sessions are later features.
6. An interrupted acknowledgement can mean the server already saved the report. Retry the unchanged operation ID: Node returns its existing receipt. Sent means that receipt also committed locally. A temporary two-minute local send lease reduces simultaneous tab sends; the server's unique owner/operation key supplies final duplicate protection. After an interrupted tab, wait for the lease to expire before manual retry.
7.422 or409 blocks that frozen snapshot. Use **Copy … to new draft**, correct the values and explicitly queue a new ID. The rejected original remains in history. Do not change the old payload while reusing its ID. Copies are unsaved until Save/Queue completes.

The receipt list is bounded to100 per server page and provides nextBefore. Local draft/outbox lists load compact summaries without image bytes/notes and show20 at a time; this is not an arbitrary-scale certification. Photos are original bytes with metadata,4 JPEG/PNG/WebP,2MiB each,6MiB total,12MP each; the server independently decodes and rejects animated/multi-page files. Transport is one bounded JSON/base64 request and atomic SQLite storage, not resumable multipart.

```sh
npm run test:browser:outbox
npm run test:browser:references
npm run test:browser:photos
npm run test:browser
npm run test:browser:storage
npm run test:browser:shell
```

The browser suites use installed Chrome/Playwright and disposable data at390/1440. They are bounded local checks, not physical-phone/Safari/background delivery certification. API tests create temporary/in-memory databases; include real socket loss after commit, simultaneous duplicate/image requests, scoped photo recovery and a real SQL failure on the second attachment. Session/database files stay in ignored `.local`; do not distribute them. See `packages/contracts/README.md` for implemented endpoints and boundaries.

For production a stable secret, HTTPS, actual persistent database storage, user provisioning and deployment verification are required. The dedicated real Node HTTPS deployment lesson comes later. One planned Gumroad collection will include all approved backend/frontend editions plus multiple-account support; none is claimed complete here and this public source has no purchase-only missing implementation.
