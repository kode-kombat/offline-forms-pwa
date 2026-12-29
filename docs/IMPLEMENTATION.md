# Part04 implementation boundary

Start94a6a191b3c4c8e84248b34596cd7d69e025d283: complete text drafts. This local source checkpoint adds local photo selection, validation, actual byte persistence and temporary previews. No form delivery is implemented.

The Node API retains Express sessions/CSRF, persistent SQLite and network-only private routes. React renders the framework-independent engine; component state is not the persistence authority. Local save and server verification have separate statuses.

## Storage

IndexedDB version2 contains records and record_summaries. Every record change updates its summary atomically. Summaries omit notes and image bytes; selected drafts load full bodies. The UI shows20 rows, but still reads/sorts all summaries: this is not unbounded-storage scalability certification.

Ordinary writes atomically check owner/unlocked state and revision. Completion, not request success, earns Saved. Failed/blocked database opening can be retried; old connections close on version change. Quota/abort preserve dirty text.

## Identity and editing

Save increments revision. Conflicts fail without overwriting; Save separate copy gets a new ID. New/open refuse dirty-text loss. Session checks preserve active edits. Busy local operations disable editing.

Local unlocked identity grants no server authority. Logout saves dirty text, locks locally, and defers unreachable server revocation. Reopening locked work never trusts the cookie to unlock automatically. Another account cannot adopt records. Web Locks serialize identity changes; an IndexedDB lease is the fallback. BroadcastChannel/periodic/visibility checks reconcile tabs. A lock-triggered emergency copy cannot overwrite another tab's accepted revision; failure leaves text visible.

## Earlier guarantees

Build-fingerprinted public worker, waiting updates, missing-asset404, origin/CSRF and API cache exclusions remain. The shell test uses current draft UI headings/controls. Its cleanup touches shell caches, not draft storage.

Current Part04 code, regression tests and image-boundary cases require independent review before an end commit/tag. Prior Part03 review does not cover these changes.

## Photo boundary

photos.js checks count and compressed byte-size bounds before reading files, recognizes JPEG/PNG/WebP signatures, checks a supplied MIME type for agreement, and requires a real image decode. Pixel count is checked after decoding; these checks do not certify arbitrary malicious-input memory safety. The browser image bitmap is closed after dimension inspection. No complete UI selection is accepted until every file succeeds.

The engine keeps selected image ArrayBuffers in the dirty draft. Explicit Save uses the existing atomic record/summary transaction; a temporary preview URL is never stored as the image. A React effect creates a Blob URL and revokes it on photo changes/unmount. Metadata summaries omit binary bytes. Existing original-owner/revision, dirty-copy and logout guards apply to photo changes as well as text.

The actual built browser check caught the inherited CSP blocking Blob image previews even though image decoding succeeded. The server now adds only img-src self/blob; script/style/object and other boundaries stay restricted. The image test requires a real nonzero decoded preview, not merely an img element or filename.

The inherited stale session-warning bug was caught in the actual photo render and is corrected in the original Part03 engine as well as this worktree. Session checks own their failure notice; recovery cannot erase an intervening quota/conflict warning. Part04 start now uses corrected Part03 end94a6a19/tag04-photos-start-v0.1.1. The earlier04 startv0.1.0 remains historical.

Status messages now carry a transient noticeFor origin. Session recovery resolves session/connection hints (and a login warning only after actual authentication); save success resolves save errors; confirmed deferred logout resolves logout retry guidance. Unrelated quota/conflict/credential warnings retain priority. Tests cover recovery to anonymous and authenticated states, save retry, deferred logout and credential-warning preservation. Notice routing is client UI state, not persisted data or server authorization.
