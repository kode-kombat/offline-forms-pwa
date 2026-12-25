# Approved implementation order

Build the complete Node/React reference first. This repository is isolated from the creator Studio so real feature branches can be reviewed and recorded independently. Preserve the old Django prototype as reference.

1. Reference foundation (implemented): real React app reaches real Express API through same-origin development proxy; structured health/error responses; API test; production frontend build; actual desktop/phone render check.
2. Shared contract and Node session/login/logout/reference data. Choose durable local/deployment storage and established authentication/session libraries before implementing auth; no browser-stored authorization claims.
3. Durable drafts/photos, service worker, lookup preparation and outbox state machine; ownership/concurrency/retry/recovery tests.
4. Explicit isolated fault fixtures, fresh setup and browser verification.
5. Actual tested start/end branches+immutable tags per feature; one IDE/terminal/browser teaching episode, fresh cold review before expanding recordings.
6. Other required editions and compatibility/account-switching collection tests.

One Gumroad product contains all editions. Source/edition implementation is incomplete. Price/license/publication remain unselected. No account/secrets/live customer data in example captures.
