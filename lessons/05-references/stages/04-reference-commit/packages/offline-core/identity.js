import { change } from './storage.js';

// Login and logout share one browser-wide lock so a delayed logout cannot revoke
// the session created by a later login. The lease fallback recovers after a tab closes.
export async function withIdentityLock(action) {
  if (navigator.locks?.request)
    return navigator.locks.request('fieldnotes-session-change', action);
  const token = crypto.randomUUID(),
    deadline = Date.now() + 20000;
  let acquired = false;
  while (!acquired) {
    const row = await change('identity-lease', (current) =>
      !current || current.until < Date.now()
        ? { id: 'identity-lease', token, until: Date.now() + 45000 }
        : undefined
    );
    acquired = row?.token === token;
    if (!acquired) {
      if (Date.now() > deadline)
        throw Error('Another tab is changing the session. Wait and retry.');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  const heartbeat = setInterval(
    () =>
      change('identity-lease', (row) =>
        row?.token === token ? { ...row, until: Date.now() + 45000 } : undefined
      ).catch(() => {}),
    5000
  );
  try {
    return await action();
  } finally {
    clearInterval(heartbeat);
    await change('identity-lease', (row) =>
      row?.token === token ? { ...row, until: 0 } : undefined
    );
  }
}
