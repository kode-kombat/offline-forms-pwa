// Delivery timing uses the device clock, not an authentication or encryption primitive.
export const RETRY_BASE_MS = 5000;
export const RETRY_CAP_MS = 15 * 60 * 1000;
const MAX_DATE = 8640000000000000;
export function parseRetryAfter(value, now = Date.now()) {
  if (typeof value !== 'string' || value.length > 200) return null;
  const text = value.trim();
  if (!text) return null;
  const date = /^\d+$/.test(text)
    ? now + Number(text) * 1000
    : /^[A-Za-z]{3,9}[ ,]/.test(text)
      ? Date.parse(text)
      : NaN;
  return Number.isFinite(date) && date >= 0 && date <= MAX_DATE
    ? Math.max(now, date)
    : null;
}
export function nextAttempt(
  attempts,
  serverNotBefore = null,
  now = Date.now(),
  random = Math.random
) {
  if (!Number.isFinite(now) || now < 0 || now > MAX_DATE - RETRY_CAP_MS)
    throw Error('Check the device clock before scheduling delivery.');
  const exponent = Math.max(0, Math.min(8, Math.floor(Number(attempts) || 1) - 1));
  const base = Math.min(RETRY_CAP_MS, RETRY_BASE_MS * 2 ** exponent);
  const sample = Number(random());
  const fraction = Number.isFinite(sample) ? Math.max(0, Math.min(1, sample)) : 0.5;
  const delay = Math.max(
    1000,
    Math.min(RETRY_CAP_MS, Math.floor(base * (0.8 + 0.4 * fraction)))
  );
  return Math.max(
    now + delay,
    Number.isFinite(serverNotBefore) &&
      serverNotBefore >= now &&
      serverNotBefore <= MAX_DATE
      ? serverNotBefore
      : 0
  );
}
export function due(row, now = Date.now()) {
  if (row.kind !== 'submission' || row.leaseUntil > now) return false;
  if (row.status === 'sending') return true; // Expired abandoned lease, same immutable ID.
  return (
    row.status === 'queued' &&
    (row.nextAttemptAt == null ||
      (Number.isFinite(row.nextAttemptAt) &&
        row.nextAttemptAt >= 0 &&
        row.nextAttemptAt <= now))
  );
}
