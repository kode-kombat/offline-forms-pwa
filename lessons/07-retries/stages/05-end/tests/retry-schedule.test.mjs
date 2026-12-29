import test from 'node:test';
import assert from 'node:assert/strict';
import {
  nextAttempt,
  parseRetryAfter,
  due,
  RETRY_CAP_MS
} from '../packages/offline-core/retry.js';
test('backoff grows, stays bounded and stores a concrete deadline once', () => {
  const now = 1800000000000;
  assert.equal(
    nextAttempt(1, null, now, () => 0.5),
    now + 5000
  );
  assert.equal(
    nextAttempt(2, null, now, () => 0.5),
    now + 10000
  );
  assert.equal(
    nextAttempt(100, null, now, () => 1),
    now + RETRY_CAP_MS
  );
  assert(nextAttempt(1, null, now, () => 0) >= now + 1000);
  const stored = nextAttempt(4, null, now, () => 0.2);
  assert.equal(
    JSON.parse(JSON.stringify({ nextAttemptAt: stored })).nextAttemptAt,
    stored
  );
});
test('valid seconds and HTTP-date retry hints are respected; malformed dates are ignored', () => {
  const now = Date.UTC(2026, 11, 26, 12);
  assert.equal(parseRetryAfter('30', now), now + 30000);
  assert.equal(parseRetryAfter(new Date(now + 60000).toUTCString(), now), now + 60000);
  assert.equal(parseRetryAfter('0', now), now);
  assert.equal(parseRetryAfter('not a date', now), null);
  assert.equal(parseRetryAfter('-5', now), null);
  assert.equal(parseRetryAfter('999999999999999999999999', now), null);
  assert.equal(
    nextAttempt(1, now + 60000, now, () => 0.5),
    now + 60000
  );
});
test('terminal or live leased rows do not run; an expired lease keeps its same operation eligible', () => {
  const now = 100000,
    base = {
      kind: 'submission',
      status: 'queued',
      id: 'same-original-id',
      nextAttemptAt: now + 5000
    };
  assert(!due(base, now));
  assert(due(base, now + 5000));
  for (const status of ['auth', 'blocked', 'sent'])
    assert(!due({ ...base, status }, now + 99999));
  assert(!due({ ...base, status: 'sending', leaseUntil: now + 1000 }, now));
  assert(due({ ...base, status: 'sending', leaseUntil: now - 1 }, now));
  assert(!due({ ...base, kind: 'draft' }, now + 99999));
});
