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
    const next = URL.createObjectURL(new Blob([photo.bytes], { type: photo.type }));
    setURL(next);
    return () => URL.revokeObjectURL(next);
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
  const [outboxSearch, setOutboxSearch] = useState(''),
    [outboxFilter, setOutboxFilter] = useState('all'),
    [outboxShown, setOutboxShown] = useState(20);
  const [, refreshAge] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => refreshAge((tick) => tick + 1), 60000);
    return () => clearInterval(timer);
  }, []);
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
  const statuses = {
    queued: 'Waiting',
    sending: 'Sending',
    auth: 'Sign in required',
    blocked: 'Needs correction',
    sent: 'Sent'
  };
  const counts = state.outbox.reduce((result, row) => {
    result[row.status] = (result[row.status] || 0) + 1;
    return result;
  }, {});
  const outboxRows = state.outbox.filter(
    (row) =>
      (outboxFilter === 'all' ||
        row.status === outboxFilter ||
        (outboxFilter === 'unsynced' && row.status !== 'sent')) &&
      [row.form.title, row.operationId, row.error?.message || '']
        .join(' ')
        .toLowerCase()
        .includes(outboxSearch.toLowerCase())
  );
  // Sample every render; the minute tick only refreshes an otherwise idle age hint.
  const now = Date.now();
  const refs = state.references,
    form = state.draft?.form;
  const location = refs?.locations.find((row) => row.id === form?.location);
  const unavailableLocation = Boolean(form?.location && !location);
  const unavailableRoom = Boolean(form?.room && !location?.rooms.includes(form.room));
  const unavailableCategory = Boolean(
    form?.category && !refs?.categories.includes(form.category)
  );
  return (
    <main>
      <p className="eyebrow">FIELDNOTES / PART10 / NODE + REACT</p>
      <h1>Your forms. Online and offline.</h1>
      <p className="intro">
        Download reference lists while connected, then choose a location, room and
        category offline. Freeze an explicit form and photo snapshot in the outbox, then
        retry it while this app can run. Pause automatic sync whenever needed.
      </p>
      <OfflineShell />
      <p role="status" data-session-recovery>
        {state.authorityStatus}
      </p>
      {!state.draft && (
        <div role="status" data-workspace-notice>
          {state.notice}
        </div>
      )}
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
                <legend>
                  {state.user
                    ? 'Sign in to verify the server session'
                    : 'Sign in to unlock saved work'}
                </legend>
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
                {['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location.hostname)
                  ? 'Synthetic localhost fixture: Holmes / community-demo-2026.'
                  : 'Use your provisioned original account. Saved local work keeps its original owner.'}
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
              <section className="panel" aria-labelledby="sync-title">
                <h2 id="sync-title">Automatic delivery</h2>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={state.syncEnabled}
                    disabled={state.busy}
                    onChange={(event) =>
                      run(() => engine.setAutomatic(event.target.checked))
                    }
                  />
                  Automatic sync while this app is open
                </label>
                <p role="status" className="hint" data-sync-status>
                  {state.syncStatus}
                </p>
                <p role="status" className="hint" data-sync-preference>
                  {state.syncPreferenceStatus}
                </p>
                {state.deliveryBusy && (
                  <p role="status">
                    Sending a frozen snapshot. You can keep editing this draft.
                  </p>
                )}
                <p className="hint">
                  Retry deadlines are saved on this device. Pausing prevents the next
                  automatic attempt; an in-flight send may finish. Phones and browsers
                  may suspend this app, so closed-app delivery timing is not guaranteed.
                </p>
              </section>
              <section className="panel" aria-labelledby="reference-title">
                <h2 id="reference-title">Prepare offline choices</h2>
                <p>
                  These lists are downloaded explicitly into this account's local
                  workspace. Preparing the public interface alone does not save its form
                  choices.
                </p>
                <button
                  type="button"
                  disabled={state.busy}
                  onClick={() => run(() => engine.downloadReferences())}
                >
                  {refs ? 'Refresh reference lists' : 'Download reference lists'}
                </button>
                <p role="status" aria-live="polite" data-reference-status>
                  {state.referenceStatus}
                </p>
                {refs && (
                  <p className="hint" data-reference-version>
                    Saved version {refs.version} ·{' '}
                    {new Date(refs.savedAt).toLocaleString()}
                    {now < refs.savedAt
                      ? ' · Device time is earlier than the saved-list time; check the clock.'
                      : now - refs.savedAt >= 86400000
                        ? ' · More than 24 hours old. Refresh when connected; saved choices remain available.'
                        : ' · Available offline.'}
                  </p>
                )}
                <p className="hint">
                  Refresh failures keep the last committed lists. A local draft may
                  remain incomplete; the server validates the frozen snapshot when you
                  send it.
                </p>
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
                    <div className="choice-grid">
                      <div>
                        <label htmlFor="draft-location">Location</label>
                        <select
                          id="draft-location"
                          name="location"
                          value={form.location || ''}
                          disabled={!refs}
                          onChange={(event) =>
                            engine.edit('location', event.target.value)
                          }
                        >
                          <option value="">Choose a location</option>
                          {unavailableLocation && (
                            <option value={form.location}>
                              {refs
                                ? 'Unavailable location: '
                                : 'Saved location (lists unavailable): '}
                              {form.location}
                            </option>
                          )}
                          {refs?.locations.map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="draft-room">Room</label>
                        <select
                          id="draft-room"
                          name="room"
                          value={form.room || ''}
                          disabled={!location}
                          onChange={(event) => engine.edit('room', event.target.value)}
                        >
                          <option value="">Choose a room</option>
                          {unavailableRoom && (
                            <option value={form.room}>
                              {refs
                                ? 'Unavailable room: '
                                : 'Saved room (lists unavailable): '}
                              {form.room}
                            </option>
                          )}
                          {location?.rooms.map((room) => (
                            <option key={room} value={room}>
                              {room}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <label htmlFor="draft-category">Category</label>
                    <select
                      id="draft-category"
                      name="category"
                      value={form.category || ''}
                      disabled={!refs}
                      onChange={(event) => engine.edit('category', event.target.value)}
                    >
                      <option value="">Choose a category</option>
                      {unavailableCategory && (
                        <option value={form.category}>
                          {refs
                            ? 'Unavailable category: '
                            : 'Saved category (lists unavailable): '}
                          {form.category}
                        </option>
                      )}
                      {refs?.categories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                    {(unavailableLocation ||
                      unavailableRoom ||
                      unavailableCategory) && (
                      <div>
                        <p role="status" className="hint" data-unavailable-choices>
                          {refs
                            ? 'Some saved choices are unavailable in these lists. Values shown below have been kept. Choose replacements before a later submission.'
                            : 'Reference lists are unavailable. Saved choice values are kept and shown below. Reconnect and download lists to check them.'}
                        </p>
                        <dl className="retained-choices" data-retained-choices>
                          {unavailableLocation && (
                            <>
                              <dt>Saved location ID</dt>
                              <dd>{form.location}</dd>
                            </>
                          )}
                          {unavailableRoom && (
                            <>
                              <dt>Saved room</dt>
                              <dd>{form.room}</dd>
                            </>
                          )}
                          {unavailableCategory && (
                            <>
                              <dt>Saved category</dt>
                              <dd>{form.category}</dd>
                            </>
                          )}
                        </dl>
                      </div>
                    )}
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
                            run(() => engine.addPhotos(files));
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
                        onClick={() => run(() => engine.queueDraft())}
                      >
                        Queue immutable snapshot
                      </button>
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
              <section className="panel" aria-labelledby="outbox-title">
                <h2 id="outbox-title">Outbox</h2>
                <p>
                  Queued snapshots are immutable. Automatic retries use saved deadlines
                  while this app can run. A lost response can be retried with the same
                  operation ID. Sent means a server receipt also committed locally.
                </p>
                <dl className="sync-counts" aria-label="Delivery counts">
                  {Object.entries(statuses).map(([status, label]) => (
                    <div key={status}>
                      <dt>{label}</dt>
                      <dd data-status-count={status}>{counts[status] || 0}</dd>
                    </div>
                  ))}
                </dl>
                <div className="actions">
                  <button
                    type="button"
                    disabled={state.busy || state.deliveryBusy || state.batchBusy}
                    onClick={() => run(() => engine.syncAll())}
                  >
                    Sync all unsynced
                  </button>
                  {state.batchBusy && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => engine.stopSyncAll()}
                    >
                      Stop after current attempt
                    </button>
                  )}
                </div>
                <p role="status" data-batch-status>
                  {state.batchStatus}
                </p>
                <p className="hint">
                  Sync all is a manual, sequential pass over this account’s current
                  queue. New snapshots wait for a later pass. Server minimum waits and
                  live leases are skipped; rejected snapshots need a corrected new
                  draft. Paused automatic sync does not disable this explicit action.
                </p>
                <div className="choice-grid">
                  <label>
                    Find a queued snapshot
                    <input
                      value={outboxSearch}
                      onChange={(e) => {
                        setOutboxSearch(e.target.value);
                        setOutboxShown(20);
                      }}
                    />
                  </label>
                  <div>
                    <label htmlFor="outbox-filter">Delivery status</label>
                    <select
                      id="outbox-filter"
                      value={outboxFilter}
                      onChange={(e) => {
                        setOutboxFilter(e.target.value);
                        setOutboxShown(20);
                      }}
                    >
                      <option value="all">All statuses</option>
                      <option value="unsynced">All unsynced</option>
                      {Object.entries(statuses).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p>
                  {outboxRows.length} matching snapshots ·{' '}
                  {Math.min(outboxShown, outboxRows.length)} shown
                </p>
                {!outboxRows.length && (
                  <p>No snapshots match this search and status.</p>
                )}
                <ul className="drafts">
                  {outboxRows.slice(0, outboxShown).map((row) => (
                    <li key={row.id} data-outbox-id={row.id}>
                      <strong>{row.form.title}</strong>
                      <span className={'delivery-badge status-' + row.status}>
                        {statuses[row.status] || row.status}
                      </span>
                      <span data-delivery-status>
                        {row.status} · {row.photos.length} photos · {row.attempts}{' '}
                        attempts
                      </span>
                      <span className="hint">Operation ID: {row.operationId}</span>
                      {row.status === 'queued' && (
                        <span className="hint" data-next-attempt>
                          {row.nextAttemptAt > 0
                            ? 'Next eligible automatic attempt: ' +
                              new Date(row.nextAttemptAt).toLocaleString()
                            : 'Ready for a connected send.'}
                        </span>
                      )}
                      {row.receipt && <span>Server receipt: {row.receipt}</span>}
                      {row.status === 'auth' && (
                        <p>
                          Sign in as this snapshot’s original account. Automatic
                          delivery resumes when enabled; otherwise use Send or Sync all.
                          The saved form and photos are retained.
                        </p>
                      )}
                      {row.status === 'blocked' && (
                        <p>
                          Copy to a new draft, correct the rejected values, then queue
                          the new operation. The original rejected snapshot stays
                          unchanged.
                        </p>
                      )}
                      {row.history?.length > 0 && (
                        <details>
                          <summary>
                            Recent delivery history for {row.form.title}
                          </summary>
                          <ol className="delivery-history">
                            {row.history.map((item, index) => (
                              <li key={index}>
                                <time dateTime={new Date(item.at).toISOString()}>
                                  {new Date(item.at).toLocaleString()}
                                </time>{' '}
                                · {statuses[item.status] || item.status}: {item.message}
                              </li>
                            ))}
                          </ol>
                          <p className="hint">
                            Last ten local delivery events, not a server audit log.
                            Earlier snapshots may have no history.
                          </p>
                        </details>
                      )}
                      {row.error && <p role="status">{row.error.message}</p>}
                      {row.status === 'sending' && (
                        <p className="hint">
                          After an interrupted view, the same snapshot can retry after
                          its local lease expires. The same ID prevents another server
                          record.
                        </p>
                      )}
                      <div className="actions">
                        {row.status !== 'sent' && row.status !== 'blocked' && (
                          <button
                            type="button"
                            disabled={
                              state.busy || state.deliveryBusy || state.batchBusy
                            }
                            onClick={() => run(() => engine.sendOne(row.id))}
                          >
                            Send {row.form.title}
                          </button>
                        )}
                        <button
                          type="button"
                          className="secondary"
                          disabled={state.busy}
                          onClick={() => run(() => engine.copyQueued(row.id))}
                        >
                          Copy {row.form.title} to new draft
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                {outboxShown < outboxRows.length && (
                  <button type="button" onClick={() => setOutboxShown((n) => n + 20)}>
                    Show more snapshots
                  </button>
                )}
              </section>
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
        retain their original bytes, including any embedded metadata. Outbox history is
        not an external backup.
      </aside>
    </main>
  );
}
createRoot(document.getElementById('root')).render(<App />);
