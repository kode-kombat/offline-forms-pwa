import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { OfflineShell } from './offline-shell.jsx';

let csrfToken;
async function api(route, body, retry = true) {
  const response = await fetch('/api/' + route, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers:
      body === undefined
        ? {}
        : { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken || '' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json();
  if (data.csrfToken) csrfToken = data.csrfToken;
  if (!response.ok) {
    if (data.error?.code === 'csrf' && retry) {
      await api('session');
      return api(route, body, false);
    }
    throw Error(data.error?.message || 'Request failed.');
  }
  return data;
}
function App() {
  const [user, setUser] = useState(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [observed, setObserved] = useState(null);
  async function checkSession() {
    const data = await api('session');
    setUser(data.user);
    setObserved({ path: '/api/session', status: 200, body: { user: data.user } });
  }
  async function run(task) {
    setBusy(true);
    setNotice('');
    try {
      await task();
    } catch (error) {
      setNotice(
        navigator.onLine
          ? error.message || 'Could not reach the server.'
          : 'Offline: the interface reopened, but server identity cannot be checked. Reconnect to sign in or inspect protected data.'
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    run(checkSession).finally(() => setReady(true));
  }, []);
  return (
    <main>
      <p className="eyebrow">FIELDNOTES / PART02 / NODE + REACT</p>
      <h1>Keep your login after reload.</h1>
      <p className="intro">
        The browser sends its session cookie. The Node server checks the saved session
        before trusting the request.
      </p>
      <OfflineShell />
      <div role="status">{notice}</div>
      {!ready ? (
        <p>Checking the server session…</p>
      ) : user ? (
        <section className="panel">
          <h2>Signed in as {user.name}</h2>
          <p>
            Reload this page, then inspect the response below. A saved name in browser
            storage cannot authorize a server request.
          </p>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api('logout', {});
                await checkSession();
                setNotice('Signed out. The server session is revoked.');
              })
            }
          >
            Sign out
          </button>
        </section>
      ) : (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            run(async () => {
              await api('session');
              const result = await api('login', {
                username: data.get('username'),
                password: data.get('password')
              });
              setUser(result.user);
              form.reset();
              await checkSession();
              setNotice('Signed in. Reload to check session persistence.');
            });
          }}
        >
          <fieldset disabled={busy}>
            <legend>Sign in</legend>
            <label>
              Username
              <input name="username" autoComplete="username" required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button type="submit">Sign in</button>
          </fieldset>
          <p className="hint">
            Synthetic localhost fixture: Holmes / community-demo-2026
          </p>
        </form>
      )}
      <section className="panel result">
        <h2>Inspect the actual server response</h2>
        <div className="actions">
          <button disabled={busy} onClick={() => run(checkSession)}>
            Check session
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const response = await fetch('/api/lookups', {
                  credentials: 'same-origin',
                  cache: 'no-store'
                });
                setObserved({
                  path: '/api/lookups',
                  status: response.status,
                  body: await response.json()
                });
              })
            }
          >
            Check protected endpoint
          </button>
        </div>
        <pre tabIndex="0" aria-label="Actual API response">
          {observed ? JSON.stringify(observed, null, 2) : 'No response inspected yet.'}
        </pre>
        <p className="hint">
          Cookie and CSRF values are omitted from this display. Protected data
          returns401 after sign-out.
        </p>
      </section>
      <aside>
        This checkpoint adds an installable offline interface. Saved form drafts, photo
        bytes and submission retries are later features. Offline reopening does not
        authenticate a server request.
      </aside>
    </main>
  );
}
createRoot(document.getElementById('root')).render(<App />);
