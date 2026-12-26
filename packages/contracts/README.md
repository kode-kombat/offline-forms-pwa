# API contract: implemented Node checkpoint06

This document describes the Node/Express implementation in this checkpoint. Other backends/frontends and the advertised nine pairings have **not** been implemented or verified here. A schema or this document alone does not establish interoperability. Full-account switching, automatic retries and renewed-session recovery are later work.

All endpoints share the app's origin. Protected responses use Cache-Control: no-store and stay outside the public worker cache. Session identity comes from the HttpOnly, SameSite=Lax cookie. Mutations require the current X-CSRF-Token from session/login responses; a supplied Origin must match the app's expected origin. The browser sends credentials same-origin. Server cookies are Secure in configured production mode.

- GET /api/health: public status/backend/contractVersion.
- GET /api/session: `{user: null | {id: string, name: string}, csrfToken: string}`.
- POST /api/login: `{username, password}`; returns user and a new CSRF token after session regeneration. Rate limited.
- POST /api/logout: `{}`; destroys the session and clears its cookie. A local lock and deferred server sign-out are separate concerns.
- GET /api/lookups: authenticated `{version, locations: [{id,name,rooms: string[]}], categories: string[]}`. Cached copies do not override server submission validation.
- POST /api/submissions: authenticated JSON `{operationId: UUID, ownerId: string, form: {title,location,room,category,notes}, attachments: [{attachmentId: UUID,name,base64}]}`. The owner must equal the cookie's actual account. Title trimmed length >=3 and raw length <=120; notes <=6000 code units. Location/room/category must be valid current server values. No extra form/body/attachment keys. Up to4 original JPEG/PNG/WebP files,2MiB each/6MiB total/12MP each. Server decodes file bytes, rejects multi-page/animated inputs and invalid formats, and keeps original accepted bytes (including metadata). The JSON limit is10MiB, not a claim to accept arbitrary files or resumable uploads. Other JSON endpoints retain the16KiB parser.
- Successful submission: `{receipt: string, photos: number, duplicate: boolean}`. One SQLite transaction stores report and all attachment bytes. Unique `(owner_id,operation_id)` plus the request's deterministic fingerprint returns the same receipt for exactly the same request. Changed contents with an already-used ID return409 conflict. Async decode is followed by an in-transaction uniqueness recheck. A lost response can leave an accepted server record: retry the unchanged operation; never invent a new ID for a delivery retry.
- GET /api/submissions?before=<positive integer>: authenticated compact owner-only page, at most100 items. `{reports: [{receipt,operationId,title,photos,createdAt}], nextBefore: integer | null}`. Follow nextBefore when non-null. The listing intentionally omits notes/image bytes.
- GET /api/submissions/:receipt/photos/:attachment: authenticated original-owner photo bytes with decoded Content-Type and attachment disposition. Other accounts get404.

Failures use `{error:{code,message}}`:400 invalid JSON/cursor,401 sign-in needed,403 CSRF/owner,409 changed operation conflict,413 size,422 validation,429 login rate limit,500 unexpected server error. A missing HTTP response has no invented status. Retrying422/409 with altered content under the old ID is not a correction: copy the original to a **new draft**, correct it, and explicitly queue its new ID.

The app factory's optional `beforeAcknowledgement(req,res,result)` hook exists for an isolated caller-controlled test fixture to sever real sockets after commit or on duplicate acknowledgement. The shipped server passes no hook; there is no HTTP fault endpoint or environment switch for it.
