import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Fieldnotes } from '@fieldnotes/offline-core';
import { OfflineShell } from './offline-shell.jsx';
import './style.css';

const engine = new Fieldnotes();
const run = (task) => engine.safe(task);
function Photo({ photo, busy }) {
  const [url, setURL] = useState('');
  useEffect(() => {
    const next = ''; // Exercise: create a preview from stored bytes.
    setURL(next);
    return () => {}; // Exercise: release its temporary URL.
  }, [photo]);
  return (
    <li className="photo">
      <img src={url} alt={photo.name} />
      <span>{photo.name}</span>
      <span>
        {Math.ceil(photo.bytes.byteLength / 1024)} KiB · {photo.width} × {photo.height}
      </span>
      <button
        type="button"
        className="secondary"
        disabled={busy}
        onClick={() => run(() => engine.removePhoto(photo.id))}
      >
        Remove {photo.name}
      </button>
    </li>
  );
}
function App() {
  const state = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  const [search, setSearch] = useState(''),
    [shown, setShown] = useState(20);
  useEffect(() => {
    engine.start();
    return () => engine.dispose();
  }, []);
  useEffect(() => {
    const warn = (event) => {
      if (state.dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [state.dirty]);
  const rows = state.records.filter((row) =>
    (row.form.title || '').toLowerCase().includes(search.toLowerCase())
  );
  return (
    <main>
      <p className="eyebrow">FIELDNOTES / PART04 / NODE + REACT</p>
      <h1>Keep photos with an offline draft.</h1>
      <p className="intro">
        Save the text and photo bytes together on this device. A preview is unsaved
        until Save draft commits it. This checkpoint does not upload forms.
      </p>
      <OfflineShell />
      {!state.draft && <div role="status">{state.notice}</div>}
      {!state.ready ? (
        <p>Opening your workspace…</p>
      ) : (
        <>
          {state.storageError && (
            <button
              className="secondary"
              onClick={() => run(() => engine.start())}
              disabled={state.busy}
            >
              Retry opening workspace
            </button>
          )}
          {(!state.user || state.needsLogin) && (
            <form
              className="panel"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget,
                  fields = new FormData(form);
                run(async () => {
                  await engine.login(fields.get('username'), fields.get('password'));
                  form.reset();
                });
              }}
            >
              <fieldset disabled={state.busy}>
                <legend>Sign in to unlock saved work</legend>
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
                Synthetic localhost fixture: Holmes / community-demo-2026. This
                single-account workspace keeps its original owner.
              </p>
              {state.logoutPending && (
                <button
                  type="button"
                  className="secondary"
                  disabled={state.busy}
                  onClick={() => run(() => engine.flushLogout())}
                >
                  Retry server sign-out
                </button>
              )}
            </form>
          )}
          {state.user && (
            <>
              <section className="panel" aria-labelledby="workspace-title">
                <h2 id="workspace-title">
                  {state.needsLogin
                    ? 'Saved local workspace'
                    : 'Server session checked'}
                  : {state.user.name}
                </h2>
                <p>
                  {state.needsLogin
                    ? 'Local access is not server authorization. Your unlocked workspace can keep local drafts while disconnected.'
                    : 'This page checked the server session. Local drafts still stay on this device.'}
                </p>
                <div className="actions">
                  <button
                    className="secondary"
                    disabled={state.busy}
                    onClick={() => run(() => engine.checkSession())}
                  >
                    Check server session
                  </button>
                  <button
                    className="secondary"
                    disabled={state.busy}
                    onClick={() => run(() => engine.logout())}
                  >
                    Sign out and lock
                  </button>
                </div>
              </section>
              {state.draft && (
                <form
                  className="panel"
                  onSubmit={(event) => {
                    event.preventDefault();
                    run(() => engine.saveDraft());
                  }}
                >
                  <fieldset disabled={state.busy}>
                    <legend>Inspection draft</legend>
                    <label>
                      Title
                      <input
                        name="title"
                        value={state.draft.form.title}
                        maxLength={120}
                        onChange={(event) => engine.edit('title', event.target.value)}
                      />
                    </label>
                    <label htmlFor="draft-notes">Notes</label>
                    <textarea
                      id="draft-notes"
                      name="notes"
                      rows="5"
                      value={state.draft.form.notes}
                      maxLength={6000}
                      onChange={(event) => engine.edit('notes', event.target.value)}
                    />
                    <section className="photos" aria-labelledby="photo-title">
                      <h2 id="photo-title">Photos</h2>
                      <p className="hint">
                        Up to four JPEG, PNG or WebP images; 2 MiB each, 6 MiB total, up
                        to 12 megapixels each. Photos remain unsaved until Save draft
                        completes.
                      </p>
                      <label>
                        Add photos
                        <input
                          type="file"
                          name="photos"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={(event) => {
                            const files = [...event.target.files];
                            event.target.value = '';
                            engine.notify('Exercise: connect selected photo bytes.');
                          }}
                        />
                      </label>
                      <ul className="photo-list">
                        {state.draft.photos.map((photo) => (
                          <Photo key={photo.id} photo={photo} busy={state.busy} />
                        ))}
                      </ul>
                    </section>
                    <div className="actions">
                      <button type="submit">Save draft</button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => run(() => engine.saveCopy())}
                      >
                        Save separate copy
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => run(() => engine.newDraft())}
                      >
                        New draft
                      </button>
                    </div>
                  </fieldset>
                  <p role="status" aria-live="polite" className="save-state">
                    {state.saveStatus}
                  </p>
                  <div role="status">{state.notice}</div>
                  <p className="hint">
                    Typing alone is not a completed save. Keep this page open after a
                    save error and copy your text before leaving. Browser leaving
                    warnings are not a backup.
                  </p>
                </form>
              )}
              <section className="panel" aria-labelledby="drafts-title">
                <h2 id="drafts-title">Saved drafts</h2>
                <label>
                  Find a saved draft
                  <input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setShown(20);
                    }}
                  />
                </label>
                <p>
                  {rows.length} matching drafts · {Math.min(shown, rows.length)} shown
                </p>
                <ul className="drafts">
                  {rows.slice(0, shown).map((row) => (
                    <li key={row.id}>
                      <strong>{row.form.title || 'Untitled draft'}</strong>
                      <span>Saved {new Date(row.updated).toLocaleString()}</span>
                      <button
                        className="secondary"
                        disabled={state.busy}
                        onClick={() => run(() => engine.openDraft(row.id))}
                      >
                        Open {row.form.title || 'untitled draft'}
                      </button>
                    </li>
                  ))}
                </ul>
                {shown < rows.length && (
                  <button
                    className="secondary"
                    onClick={() => setShown((value) => value + 20)}
                  >
                    Show more drafts
                  </button>
                )}
              </section>
            </>
          )}
        </>
      )}
      <aside>
        Clearing browser data can remove local-only drafts and photos. Saved images
        retain their original bytes. Server delivery is a later feature.
      </aside>
    </main>
  );
}
createRoot(document.getElementById('root')).render(<App />);
