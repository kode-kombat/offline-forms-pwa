# Pending draft navigation safety correction

The original filming checkpoint checked dirty state before an asynchronous read,
but left editing enabled. A contending IndexedDB transaction could delay Open;
typing meanwhile was silently overwritten when that read completed.

Open now uses the same exclusive local-operation boundary as Save. Fields and
navigation controls are disabled while it reads. It checks dirty state inside
that boundary, captures the original account and rereads the saved owner/lock
before applying the result. It rejects a changed or locked workspace.

Run `npm run test:browser:navigation` from a fresh install. The test uses real
IndexedDB contention and the actual built UI at 390 and 1440 pixels. It checks
pending editor/action controls, dirty-navigation refusal, committed new text and
owner-lock/account changes. Synthetic test data and its owned API are disposable.

Earlier immutable tags remain historical filming checkpoints, not corrected
release candidates. Use the revised START-HERE and checkpoint index supplied
with this archive. The movie correction segment explains this additional patch.
