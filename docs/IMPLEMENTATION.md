# Part03 implementation boundary

Start95607433248c46bfdf3bb4816663ebe745790775: complete offline shell. This local checkpoint adds text drafts and a single original-owner local workspace. No form delivery/photos yet.

The Node API retains Express sessions/CSRF, persistent SQLite and network-only private routes. React renders the framework-independent engine; component state is not the persistence authority. Local save and server verification have separate statuses.

## Storage

IndexedDB version2 contains records and record_summaries. Every record change updates its summary atomically. Summaries omit notes and image bytes; selected drafts load full bodies. The UI shows20 rows, but still reads/sorts all summaries: this is not unbounded-storage scalability certification.

Ordinary writes atomically check owner/unlocked state and revision. Completion, not request success, earns Saved. Failed/blocked database opening can be retried; old connections close on version change. Quota/abort preserve dirty text.

## Identity and editing

Save increments revision. Conflicts fail without overwriting; Save separate copy gets a new ID. New/open refuse dirty-text loss. Session checks preserve active edits. Busy local operations disable editing.

Local unlocked identity grants no server authority. Logout saves dirty text, locks locally, and defers unreachable server revocation. Reopening locked work never trusts the cookie to unlock automatically. Another account cannot adopt records. Web Locks serialize identity changes; an IndexedDB lease is the fallback. BroadcastChannel/periodic/visibility checks reconcile tabs. A lock-triggered emergency copy cannot overwrite another tab's accepted revision; failure leaves text visible.

## Earlier guarantees

Build-fingerprinted public worker, waiting updates, missing-asset404, origin/CSRF and API cache exclusions remain. The shell test uses current draft UI headings/controls. Its cleanup touches shell caches, not draft storage.

Independent technical revision5 passes the bounded local implementation. Fresh source delivery, companion deployment, coding-video review and owner approval remain separate gates; a source pass alone does not complete the tutorial.

## Session-recovery notice ownership

The initial v0.1.0 source could retain a connection-failure notice after a valid session recovered. checkSession now records its own API failure, marks that check unverified, and clears/replaces only its own still-current notice after success. Storage and conflict notices are not erased. Draft browser tests include actual offline recovery, temporary503 recovery and quota-warning preservation across a successful session check. This source correction requires a new immutable end tag and renewed tutorial artifacts; old passes do not certify the revision.

Status messages now carry a transient noticeFor origin. Session recovery resolves session/connection hints (and a login warning only after actual authentication); save success resolves save errors; confirmed deferred logout resolves logout retry guidance. Unrelated quota/conflict/credential warnings retain priority. Tests cover recovery to anonymous and authenticated states, save retry, deferred logout and credential-warning preservation. Notice routing is client UI state, not persisted data or server authorization.
