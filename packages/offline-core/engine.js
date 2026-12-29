import { all, read, put, change, putReferenceSet } from './storage.js';
import { parseReferenceData } from './references.js';
import { withIdentityLock } from './identity.js';
import { preparePhotos } from './photos.js';
import { nextAttempt, parseRetryAfter, due } from './retry.js';

const event = (row, status, message) =>
  [...(row.history || []), { at: Date.now(), status, message }].slice(-10);
const empty = () => ({ title: '', notes: '', location: '', room: '', category: '' });
const forNotice = (error, noticeFor, noticeRecordId = null) =>
  Object.assign(error, { noticeFor, noticeRecordId });
export class Fieldnotes {
  constructor() {
    this.listeners = new Set();
    this.reconcilePending = false;
    this.snapshot = {
      ready: false,
      storageError: false,
      logoutPending: false,
      user: null,
      needsLogin: true,
      authorityStatus: '',
      authorityState: 'idle',
      draft: null,
      dirty: false,
      busy: false,
      deliveryBusy: false,
      batchBusy: false,
      batchStatus: '',
      syncEnabled: true,
      syncPreferenceStatus: '',
      syncStatus: 'Automatic sync waits for the original server account.',
      saveStatus: 'Not saved yet',
      notice: '',
      noticeFor: null,
      noticeRecordId: null,
      noticeCode: null,
      references: null,
      referenceStatus: 'Lists not downloaded yet.',
      outbox: [],
      records: []
    };
    try {
      this.channel =
        typeof BroadcastChannel === 'function'
          ? new BroadcastChannel('fieldnotes-drafts')
          : null;
    } catch {
      this.channel = null;
    }
    if (this.channel)
      this.channel.onmessage = () => this.safe(() => this.reconcile(true));
  }
  subscribe = (fn) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.snapshot;
  set(patch) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const fn of this.listeners) fn();
  }
  notify(notice, noticeFor = 'general', noticeRecordId = null, noticeCode = null) {
    this.set({ notice, noticeFor, noticeRecordId, noticeCode });
  }
  broadcast() {
    this.channel?.postMessage({ changed: true });
  }
  async safe(fn) {
    try {
      return await fn();
    } catch (error) {
      this.notify(
        error.message || 'The operation did not complete.',
        error.noticeFor || 'general',
        error.noticeRecordId || null,
        error.code || null
      );
    }
  }
  async exclusive(fn) {
    if (this.snapshot.busy) throw Error('Wait for the current local operation.');
    this.set({ busy: true });
    try {
      return await fn();
    } finally {
      this.set({ busy: false });
      if (this.reconcilePending) {
        this.reconcilePending = false;
        await this.safe(() => this.reconcile(true));
      }
    }
  }
  async api(route, body, retry = true) {
    let response;
    try {
      response = await fetch('/api/' + route, {
        method: body === undefined ? 'GET' : 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
        headers:
          body === undefined
            ? {}
            : { 'Content-Type': 'application/json', 'X-CSRF-Token': this.csrf || '' },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch {
      this.set({ needsLogin: true });
      throw forNotice(
        Error('Could not reach the server. Local save status is shown separately.'),
        'connection'
      );
    }
    if (response.status === 401 && route !== 'login') this.set({ needsLogin: true });
    const retryAfterAt = [429, 503].includes(response.status)
      ? parseRetryAfter(response.headers.get('Retry-After'))
      : null;
    let data;
    try {
      data = await response.json();
    } catch {
      throw forNotice(
        Object.assign(
          Error(
            'The server response could not be read. Delivery is unconfirmed; keep the original snapshot.'
          ),
          { status: response.status, code: 'unexpected_response', retryAfterAt }
        ),
        'connection'
      );
    }
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw forNotice(
        Object.assign(
          Error(
            'The server returned an invalid API response. Keep the unchanged snapshot for retry.'
          ),
          { status: response.status, code: 'unexpected_response', retryAfterAt }
        ),
        'connection'
      );
    if (data.csrfToken) this.csrf = data.csrfToken;
    const mayRenew = retry && !['renew', 'login', 'logout'].includes(route);
    if (
      mayRenew &&
      ((response.status === 401 && data.error?.code === 'access_expired') ||
        (response.ok && route === 'session' && data.renewalAvailable === true))
    ) {
      await this.renewAuthority();
      return this.api(route, body, false);
    }

    if (!response.ok) {
      if (
        (response.status === 401 && route !== 'login') ||
        data.error?.code === 'owner'
      )
        this.set({ needsLogin: true });
      if (data.error?.code === 'csrf' && retry) {
        await this.api('session');
        return this.api(route, body, false);
      }
      throw forNotice(
        Object.assign(
          Error(data.error?.message || 'The server request did not complete.'),
          { status: response.status, code: data.error?.code, retryAfterAt }
        ),
        response.status >= 500
          ? 'connection'
          : route === 'login'
            ? 'login'
            : ['session', 'logout'].includes(route)
              ? 'session'
              : 'general'
      );
    }
    if (
      response.ok &&
      route === 'session' &&
      data.user === null &&
      data.renewalAvailable !== true
    )
      this.set({
        authorityState: 'needs-login',
        authorityStatus:
          'Sign in as the original account to restore server access. Saved forms remain on this device.'
      });
    return data;
  }
  async renewAuthority() {
    if (!this.renewing) {
      const ownerId = this.snapshot.user?.id;
      this.set({
        authorityStatus: 'Renewing short server access…',
        authorityState: 'renewing'
      });
      this.renewing = this.api('renew', {}, false)
        .then((result) => {
          if (!result.user?.id || (ownerId && result.user.id !== ownerId))
            throw Object.assign(
              Error(
                'The server account changed. Sign in as the queued forms’ original account.'
              ),
              { status: 401, code: 'owner' }
            );
          this.set({
            needsLogin: false,
            authorityState: 'verified',
            authorityStatus:
              'Server access renewed. Original snapshots remain unchanged.'
          });
          return result;
        })
        .catch((error) => {
          this.set({
            needsLogin: true,
            authorityState: 'error',
            authorityStatus:
              'Access could not renew: ' +
              error.message +
              ' Saved forms and photos remain on this device.'
          });
          throw error;
        })
        .finally(() => {
          this.renewing = null;
        });
    }
    return this.renewing;
  }
  async resumeOriginalAuthRows(ownerId) {
    if (this.snapshot.user?.id !== ownerId) return;
    for (const row of this.snapshot.outbox.filter(
      (row) => row.ownerId === ownerId && row.status === 'auth'
    )) {
      await change(
        row.id,
        (current) => {
          if (
            !current ||
            current.ownerId !== ownerId ||
            current.kind !== 'submission' ||
            current.status !== 'auth'
          )
            return undefined;
          return {
            ...current,
            status: 'queued',
            nextAttemptAt: Math.max(Date.now(), current.retryNotBefore || 0),
            updated: Date.now(),
            error: null,
            history: event(
              current,
              'queued',
              'Original server account verified again. The unchanged snapshot is eligible to resume.'
            )
          };
        },
        ownerId
      );
    }
    await this.refresh();
    const hinted = this.snapshot.outbox.find(
      (row) => row.id === this.snapshot.noticeRecordId
    );
    if (
      this.snapshot.noticeFor === 'outbox' &&
      ['auth', 'owner', 'access_expired'].includes(this.snapshot.noticeCode) &&
      hinted?.ownerId === ownerId &&
      hinted.status === 'queued' &&
      !hinted.error
    )
      this.notify(
        'Original server account verified. This unchanged snapshot is queued; automatic delivery follows the saved preference, or use Send.',
        'outbox',
        hinted.id
      );
    this.broadcast();
  }
  async start() {
    if (this.starting) return this.starting;
    this.starting = (async () => {
      let owner;
      await this.exclusive(() =>
        withIdentityLock(async () => {
          owner = await read('device-owner');
          if (owner?.locked) this.set({ logoutPending: Boolean(owner.logoutPending) });
          else if (owner) await this.enter(owner.user, false);
          this.set({ ready: true, storageError: false, notice: '', noticeFor: null });
        })
      );
      if (!this.timer) {
        this.timer = setInterval(
          () =>
            this.safe(async () => {
              await this.reconcile(false);
              await this.tick();
            }),
          1000
        );
        this.online = () =>
          this.safe(async () => {
            await this.flushLogout();
            await this.checkSession();
            await this.tick();
          });
        this.offline = () => this.set({ needsLogin: true });
        this.visible = () => {
          if (!document.hidden)
            this.safe(async () => {
              await this.reconcile(true);
              await this.tick();
            });
        };
        addEventListener('offline', this.offline);
        addEventListener('online', this.online);
        document.addEventListener('visibilitychange', this.visible);
      }
      // Local drafts reopen before a slow or unreachable server can answer.
      if (owner?.locked) this.safe(() => this.flushLogout());
      else this.safe(() => this.checkSession());
    })().catch((error) => {
      this.starting = null;
      this.set({
        ready: true,
        storageError: true,
        noticeFor: 'storage',
        notice:
          'Could not open this workspace. Allow storage or close older app tabs, then retry. ' +
          error.message
      });
    });
    return this.starting;
  }
  blank() {
    return {
      id: crypto.randomUUID(),
      ownerId: this.snapshot.user.id,
      kind: 'draft',
      revision: 0,
      form: empty(),
      photos: [],
      updated: Date.now()
    };
  }
  async enter(user, authenticated) {
    const owner = await read('device-owner');
    if (owner && owner.user.id !== user.id) {
      await this.api('logout', {});
      throw forNotice(
        Error(
          'This single-account workspace belongs to another account. Sign in to its original account; saved work cannot transfer.'
        ),
        'login'
      );
    }
    if (owner?.locked && !authenticated)
      throw Error('Sign in to unlock the saved workspace.');
    await put({ id: 'device-owner', user, locked: false, logoutPending: false });
    const active = this.snapshot.user?.id === user.id ? this.snapshot.draft : null;
    this.set({ user, needsLogin: !authenticated, logoutPending: false });
    await this.refresh();
    await this.loadReferences();
    await this.loadSyncSettings();
    if (authenticated) {
      // Exercise: make original-owner auth snapshots eligible after verified login.
      if (['error', 'needs-login'].includes(this.snapshot.authorityState))
        this.set({
          authorityState: 'verified',
          authorityStatus:
            'Original server account verified. Saved forms and photos remain available.'
        });
    }
    if (!active) {
      const latest = this.snapshot.records[0],
        row = latest ? await read(latest.id) : null;
      this.set({
        draft: row || this.blank(),
        dirty: false,
        saveStatus: row ? 'Saved on this device' : 'Not saved yet'
      });
    }
    this.broadcast();
  }
  async checkSession() {
    if (!this.snapshot.ready || this.snapshot.busy) return;
    return withIdentityLock(async () => {
      const owner = await read('device-owner');
      if (owner?.locked) return;
      const data = await this.api('session').catch((error) => {
        error.noticeFor = 'session';
        this.set({ needsLogin: true });
        throw error;
      });
      if (!data.user) {
        this.set({ needsLogin: true });
        this.clearSessionFailure(false);
        return;
      }
      await this.enter(data.user, true);
      this.clearSessionFailure(true);
    });
  }
  clearSessionFailure(authenticated) {
    if (
      ['session', 'connection'].includes(this.snapshot.noticeFor) ||
      (authenticated && this.snapshot.noticeFor === 'login')
    )
      this.notify(
        authenticated
          ? 'Server session checked again. Local save status is unchanged.'
          : 'Server is reachable. Sign in again to verify this workspace.',
        'session'
      );
  }
  clearEditorNotice() {
    if (['save', 'general'].includes(this.snapshot.noticeFor)) this.notify('', null);
  }
  updateLogoutNotice(owner) {
    if (
      owner?.locked &&
      !owner.logoutPending &&
      ['logout', 'connection'].includes(this.snapshot.noticeFor)
    )
      this.notify('Server sign-out completed. Local drafts remain locked.', 'logout');
    else if (!owner?.locked && this.snapshot.noticeFor === 'logout')
      this.notify('', null);
  }
  async login(username, password) {
    return this.exclusive(async () => {
      if (this.snapshot.dirty) await this.save();
      return withIdentityLock(async () => {
        try {
          await this.finishLogout();
        } catch {}
        await this.api('session', undefined, false);
        const result = await this.api('login', { username, password });
        try {
          await this.enter(result.user, true);
        } catch (error) {
          this.set({ needsLogin: true });
          try {
            await this.api('logout', {});
          } catch {}
          throw error;
        }
        this.notify('Signed in. Saved drafts remain on this device.', 'session');
      });
    });
  }
  async logout() {
    return this.exclusive(async () => {
      if (this.snapshot.dirty) await this.save();
      return withIdentityLock(async () => {
        const owner = await read('device-owner');
        if (owner) await put({ ...owner, locked: true, logoutPending: true });
        this.set({
          user: null,
          authorityState: 'idle',
          authorityStatus: '',
          references: null,
          referenceStatus: 'Lists are locked with this workspace.',
          draft: null,
          outbox: [],
          records: [],
          dirty: false,
          needsLogin: true,
          logoutPending: Boolean(owner)
        });
        this.broadcast();
        try {
          await this.finishLogout();
          this.notify(
            'Signed out. Saved drafts are locked for this account.',
            'logout'
          );
        } catch {
          this.notify(
            'Locked on this device. Reconnect and retry server sign-out.',
            'logout'
          );
        }
      });
    });
  }
  async finishLogout() {
    const owner = await read('device-owner');
    if (!owner?.locked || !owner.logoutPending) {
      this.set({ logoutPending: false });
      this.updateLogoutNotice(owner);
      return;
    }
    try {
      await this.api('session', undefined, false);
      await this.api('logout', {});
      await change('device-owner', (row) =>
        row?.locked ? { ...row, logoutPending: false } : undefined
      );
    } catch (error) {
      throw forNotice(error, 'logout');
    }
    this.set({ logoutPending: false });
    this.updateLogoutNotice(await read('device-owner'));
    this.broadcast();
  }
  flushLogout() {
    return withIdentityLock(() => this.finishLogout());
  }
  edit(field, value) {
    if (
      this.snapshot.busy ||
      !this.snapshot.draft ||
      !['title', 'notes', 'location', 'room', 'category'].includes(field)
    )
      return;
    this.set({
      draft: {
        ...this.snapshot.draft,
        form: {
          ...this.snapshot.draft.form,
          [field]: value,
          ...(field === 'location' ? { room: '' } : {})
        }
      },
      dirty: true,
      saveStatus: 'Unsaved changes'
    });
  }
  async loadReferences() {
    const ownerId = this.snapshot.user?.id;
    if (!ownerId) return;
    const cached = await read('refs:' + ownerId);
    if (this.snapshot.user?.id !== ownerId) return;
    if (!cached) {
      this.set({ references: null, referenceStatus: 'Lists not downloaded yet.' });
      return;
    }
    try {
      if (
        cached.kind !== 'references' ||
        cached.ownerId !== ownerId ||
        !Number.isFinite(cached.savedAt) ||
        cached.savedAt <= 0 ||
        cached.savedAt > 8640000000000000 ||
        typeof cached.downloadId !== 'string' ||
        !cached.downloadId ||
        cached.downloadId.length > 80
      )
        throw Error('Invalid local reference metadata.');
      const data = parseReferenceData(cached);
      if (this.snapshot.references?.downloadId !== cached.downloadId) {
        this.set({
          references: { ...cached, ...data },
          referenceStatus: 'Saved reference lists are available on this device.'
        });
        if (this.snapshot.noticeFor === 'references')
          this.notify(
            'Reference lists updated in another view. Draft edits are unchanged.',
            'references'
          );
      }
    } catch {
      this.set({
        references: null,
        referenceStatus:
          'Saved lists could not be read. Reconnect and download them again; drafts have not been deleted.'
      });
    }
  }
  async downloadReferences() {
    return this.exclusive(async () => {
      const ownerId = this.snapshot.user?.id;
      if (!ownerId)
        throw forNotice(
          Error('Sign in to your workspace before downloading lists.'),
          'references'
        );
      this.set({ referenceStatus: 'Downloading reference lists…' });
      try {
        const data = parseReferenceData(await this.api('lookups'));
        const value = {
          ...data,
          id: 'refs:' + ownerId,
          kind: 'references',
          ownerId,
          savedAt: Date.now(),
          downloadId: crypto.randomUUID()
        };
        await putReferenceSet(ownerId, value);
        if (this.snapshot.user?.id !== ownerId) return;
        this.set({
          references: value,
          referenceStatus: 'Reference lists committed on this device.'
        });
        if (this.snapshot.noticeFor === 'references')
          this.notify(
            'Reference lists updated. Draft edits are unchanged.',
            'references'
          );
        this.broadcast();
      } catch (error) {
        this.set({
          referenceStatus: this.snapshot.references
            ? 'Refresh failed — previously saved lists remain available.'
            : 'Lists unavailable. Reconnect and retry downloading them.'
        });
        throw forNotice(
          error.name === 'QuotaExceededError'
            ? Error(
                'Browser storage is full. Previously saved lists are unchanged. Preserve your drafts before freeing space, then retry.'
              )
            : error,
          'references'
        );
      }
    });
  }
  async addPhotos(files) {
    return this.exclusive(async () => {
      const draft = this.snapshot.draft;
      if (!draft) throw Error('Open a draft before attaching photos.');
      const entries = await preparePhotos(files, draft.photos);
      if (!entries.length) return;
      this.set({
        draft: { ...draft, photos: [...draft.photos, ...entries] },
        dirty: true,
        saveStatus: 'Unsaved changes',
        noticeFor: 'save',
        notice:
          'Photos added to this draft. Save draft to keep their bytes on this device.'
      });
    });
  }
  async removePhoto(id) {
    return this.exclusive(async () => {
      const draft = this.snapshot.draft;
      if (!draft) return;
      this.set({
        draft: { ...draft, photos: draft.photos.filter((photo) => photo.id !== id) },
        dirty: true,
        saveStatus: 'Unsaved changes',
        noticeFor: 'save',
        notice: 'Photo removed from the editor. Save draft to commit the removal.'
      });
    });
  }
  async save() {
    const draft = this.snapshot.draft;
    if (!draft || !this.snapshot.user)
      throw Error('Open your workspace before saving.');
    this.set({ saveStatus: 'Saving on this device…' });
    const next = { ...draft, revision: draft.revision + 1, updated: Date.now() };
    try {
      await change(
        draft.id,
        (current) => {
          if (
            current &&
            (current.kind !== 'draft' ||
              current.ownerId !== draft.ownerId ||
              current.revision !== draft.revision)
          )
            throw Error(
              'This draft changed in another tab. Your text remains here; save a separate copy.'
            );
          return next;
        },
        draft.ownerId
      );
    } catch (error) {
      this.set({ saveStatus: 'Save failed — not saved', dirty: true });
      const failure =
        error.name === 'QuotaExceededError'
          ? Error(
              'Device storage is full. Keep this page open and copy your text; free space and retry.'
            )
          : error;
      throw forNotice(failure, 'save');
    }
    this.set({ draft: next, dirty: false, saveStatus: 'Saved on this device' });
    if (this.snapshot.noticeFor === 'save')
      this.notify('Draft saved on this device.', 'save');
    await this.refresh();
    this.broadcast();
    return next;
  }
  saveDraft() {
    return this.exclusive(() => this.save());
  }
  async saveCopy() {
    return this.exclusive(async () => {
      if (!this.snapshot.draft) return;
      this.set({
        draft: { ...this.snapshot.draft, id: crypto.randomUUID(), revision: 0 },
        dirty: true
      });
      await this.save();
      this.notify('Saved a separate draft. The original remains intact.', 'save');
    });
  }
  async newDraft() {
    if (this.snapshot.busy) return;
    if (this.snapshot.dirty)
      throw forNotice(
        Error('Save the current text before starting another draft.'),
        'save'
      );
    this.set({ draft: this.blank(), dirty: false, saveStatus: 'Not saved yet' });
    this.clearEditorNotice();
  }
  async openDraft(id) {
    return this.exclusive(async () => {
      if (this.snapshot.dirty)
        throw forNotice(
          Error('Save current changes before opening another draft.'),
          'save'
        );
      const ownerId = this.snapshot.user?.id;
      if (!ownerId) throw Error('Draft unavailable for this account.');
      const row = await read(id);
      const owner = await read('device-owner');
      if (
        !row ||
        row.kind !== 'draft' ||
        row.ownerId !== ownerId ||
        owner?.locked ||
        owner?.user?.id !== ownerId ||
        this.snapshot.user?.id !== ownerId
      )
        throw Error('Draft unavailable for this account.');
      this.set({ draft: row, dirty: false, saveStatus: 'Saved on this device' });
      this.clearEditorNotice();
    });
  }
  async queueDraft() {
    return this.exclusive(async () => {
      const draft = this.snapshot.draft,
        ownerId = this.snapshot.user?.id;
      if (!draft || !ownerId) throw Error('Open your own draft before queueing.');
      const f = draft.form,
        refs = this.snapshot.references,
        location = refs?.locations.find((x) => x.id === f.location);
      if (
        f.title.trim().length < 3 ||
        !location?.rooms.includes(f.room) ||
        !refs?.categories.includes(f.category)
      )
        throw forNotice(
          Error(
            'Before queueing, enter a title of at least three characters and choose a current location, room and category. You can still save an incomplete draft.'
          ),
          'outbox'
        );
      const saved = await this.save();
      const queued = await change(
        saved.id,
        (current) => {
          if (
            !current ||
            current.kind !== 'draft' ||
            current.ownerId !== ownerId ||
            current.revision !== saved.revision
          )
            throw Error(
              'This draft changed in another tab. Reopen it or save a separate copy before queueing.'
            );
          return {
            ...current,
            kind: 'submission',
            revision: current.revision + 1,
            status: 'queued',
            operationId: current.id,
            queuedAt: Date.now(),
            updated: Date.now(),
            attempts: 0,
            nextAttemptAt: 0,
            retryNotBefore: 0,
            error: null,
            receipt: null
          };
        },
        ownerId
      );
      this.set({ draft: this.blank(), dirty: false, saveStatus: 'Not saved yet' });
      await this.refresh();
      this.broadcast();
      this.notify(
        'Snapshot committed to the outbox on this device. It has not been sent. Edit a new draft without changing the queued snapshot.',
        'outbox',
        queued.id
      );
      return queued;
    });
  }
  async sendOne(id, { automatic = false } = {}) {
    return this.deliver(async () => {
      const ownerId = this.snapshot.user?.id;
      if (!ownerId) throw Error('Sign in as this queued form’s original owner.');
      if (!navigator.onLine)
        throw forNotice(
          Error(
            'Offline. The immutable snapshot stays queued. Reconnect, check your session and press Send.'
          ),
          'outbox'
        );
      const leaseId = crypto.randomUUID();
      const row = await change(
        id,
        (current) => {
          if (!current || current.kind !== 'submission' || current.ownerId !== ownerId)
            throw Error('Queued form unavailable for this account.');
          if (current.status === 'sent') return undefined;
          if (current.retryNotBefore > Date.now())
            throw Error(
              'The server requested a wait until ' +
                new Date(current.retryNotBefore).toLocaleString() +
                '. The unchanged snapshot stays queued.'
            );
          if (automatic && !due(current)) return undefined;
          if (current.status === 'blocked')
            throw Error(
              'The server rejected this snapshot. Copy it to a new draft to correct it; do not reuse its operation ID for changed contents.'
            );
          if (current.leaseUntil > Date.now())
            throw Error(
              'Another view is sending this snapshot. Wait for its receipt or the two-minute lease to expire.'
            );
          return {
            ...current,
            status: 'sending',
            leaseId,
            leaseUntil: Date.now() + 120000,
            attempts: current.attempts + 1,
            history: event(
              current,
              'sending',
              'Started an attempt for the original snapshot.'
            ),
            error: null,
            updated: Date.now()
          };
        },
        ownerId,
        automatic
      );
      if (!row) {
        await this.loadSyncSettings();
        await this.refresh();
        return;
      }
      await this.refresh();
      this.broadcast();
      try {
        const session = await this.api('session');
        if (session.user?.id !== ownerId) {
          this.set({ needsLogin: true });
          throw Object.assign(
            Error('Sign in again as this snapshot’s original owner before sending.'),
            { status: 401, code: 'owner' }
          );
        }
        this.set({ needsLogin: false });
        const attachments = [];
        for (const photo of row.photos) {
          const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () =>
              reject(
                Error('The saved photo could not be read. Keep the queued original.')
              );
            reader.onload = () => resolve(String(reader.result).split(',')[1]);
            reader.readAsDataURL(new Blob([photo.bytes], { type: photo.type }));
          });
          attachments.push({ attachmentId: photo.id, name: photo.name, base64 });
        }
        const result = await this.api('submissions', {
          operationId: row.operationId,
          ownerId: row.ownerId,
          form: row.form,
          attachments
        });
        if (
          typeof result.receipt !== 'string' ||
          !/^[1-9][0-9]*$/.test(result.receipt) ||
          result.photos !== row.photos.length ||
          typeof result.duplicate !== 'boolean'
        )
          throw Error(
            'No valid matching server receipt was received. Retry the same snapshot; the server may already have accepted it.'
          );
        await change(
          id,
          (current) => {
            if (current?.leaseId !== leaseId || current.ownerId !== ownerId)
              throw Error(
                'The local send lease changed. Recheck this snapshot before retrying.'
              );
            return {
              ...current,
              status: 'sent',
              history: event(
                current,
                'sent',
                'Server receipt ' + result.receipt + ' committed locally.'
              ),
              receipt: result.receipt,
              sentAt: Date.now(),
              updated: Date.now(),
              leaseUntil: 0,
              leaseId: null,
              error: null,
              nextAttemptAt: null,
              retryNotBefore: 0
            };
          },
          ownerId
        );
        this.deliveryNotice(
          'Server receipt ' +
            result.receipt +
            ' committed on this device. This snapshot is sent.',
          id
        );
      } catch (error) {
        const status =
          error.status === 401 || error.code === 'owner'
            ? 'auth'
            : [409, 422, 413].includes(error.status)
              ? 'blocked'
              : 'queued';
        error.deliveryAttemptRecorded = true;
        const retryAt =
          status === 'queued' ? nextAttempt(row.attempts, error.retryAfterAt) : null;
        try {
          await change(
            id,
            (current) =>
              current?.leaseId === leaseId
                ? {
                    ...current,
                    status,
                    history: event(current, status, error.message),
                    updated: Date.now(),
                    leaseId: null,
                    leaseUntil: 0,
                    nextAttemptAt: retryAt,
                    retryNotBefore: status === 'queued' ? error.retryAfterAt || 0 : 0,
                    error: {
                      message: error.message,
                      code: error.code || 'unconfirmed',
                      status: error.status || null
                    }
                  }
                : undefined,
            ownerId
          );
        } catch {
          // A server commit may already exist. Never replace the payload or claim
          // local receipt success when this transaction or owner check failed.
          throw forNotice(
            Error(
              'Could not record the delivery result locally. Keep this queued snapshot. After unlocking its owner and resolving storage, retry its same operation ID after the lease expires.'
            ),
            'outbox'
          );
        }
        throw forNotice(error, 'outbox');
      } finally {
        await this.refresh();
        this.broadcast();
      }
    }).catch((error) => {
      throw forNotice(error, 'outbox', id);
    });
  }
  async syncAll() {
    if (this.snapshot.batchBusy || this.deliveryActive)
      throw Error('Wait for the current delivery before starting Sync all.');
    const ownerId = this.snapshot.user?.id;
    if (!ownerId) throw Error('Sign in as the queued forms’ original owner.');
    if (!navigator.onLine)
      throw Error('Offline. Keep your snapshots; reconnect before Sync all.');
    // Capture the original-owner list once; newly queued work waits for a later batch.
    const ids = this.snapshot.outbox
      .filter(
        (row) =>
          row.ownerId === ownerId && ['queued', 'auth', 'sending'].includes(row.status)
      )
      .sort((a, b) => a.queuedAt - b.queuedAt || a.id.localeCompare(b.id))
      .map((row) => row.id);
    this.batchStop = false;
    this.set({
      batchBusy: true,
      batchStatus: 'Sync all started. You can keep editing another draft.'
    });
    let sent = 0,
      skipped = 0,
      failed = 0,
      stopReason = '';
    try {
      const session = await this.api('session');
      if (session.user?.id !== ownerId) {
        this.set({ needsLogin: true });
        throw Error(
          'Sign in again as the original account, then choose Sync all. Nothing was adopted by another account.'
        );
      }
      this.set({ needsLogin: false });
      for (const id of ids) {
        if (this.batchStop) {
          stopReason = 'Stop requested after the current attempt';
          break;
        }
        if (this.snapshot.user?.id !== ownerId) {
          stopReason = 'The original local account is no longer open';
          break;
        }
        if (!navigator.onLine) {
          stopReason = 'The device is offline';
          break;
        }
        const device = await read('device-owner');
        if (device?.locked || device?.user?.id !== ownerId) {
          stopReason = 'Unlock the original local account before continuing';
          break;
        }
        const row = await read(id);
        if (
          !row ||
          row.ownerId !== ownerId ||
          row.kind !== 'submission' ||
          !['queued', 'auth', 'sending'].includes(row.status) ||
          row.retryNotBefore > Date.now() ||
          row.leaseUntil > Date.now()
        ) {
          skipped++;
          continue;
        }
        try {
          // Await each original operation; the independent sender allows one at a time.
          await this.sendOne(id);
          const result = await read(id);
          if (result?.ownerId === ownerId && result.status === 'sent') sent++;
          else skipped++;
        } catch (error) {
          failed++;
          this.deliveryNotice(error.message, id, error.code || null);
          if (this.snapshot.needsLogin || this.snapshot.user?.id !== ownerId) {
            stopReason =
              'The connection or original server account needs attention: ' +
              error.message;
            break;
          }
        }
        this.set({
          batchStatus:
            'Sync all progress: ' +
            sent +
            ' sent, ' +
            failed +
            ' failed, ' +
            skipped +
            ' skipped.'
        });
      }
    } catch (error) {
      stopReason = error.message;
      throw error;
    } finally {
      if (
        !stopReason &&
        (this.batchStop || this.snapshot.user?.id !== ownerId || !navigator.onLine)
      )
        stopReason = this.batchStop
          ? 'Stop requested after the current attempt'
          : 'Connection or local account changed';
      const remaining = Math.max(0, ids.length - sent - failed - skipped);
      this.set({
        batchStatus:
          'Sync all ' +
          (stopReason ? 'stopped: ' + stopReason + '. ' : 'finished: ') +
          sent +
          ' sent, ' +
          failed +
          ' failed, ' +
          skipped +
          ' skipped; ' +
          remaining +
          ' not attempted. Server waits, live leases and rejected snapshots remain unchanged.'
      });
      this.set({ batchBusy: false });
      this.batchStop = false;
    }
  }
  stopSyncAll() {
    this.batchStop = true;
    this.set({
      batchStatus:
        'Stopping Sync all after the current attempt. Its receipt may still arrive.'
    });
  }
  async deliver(fn) {
    if (this.deliveryActive)
      throw Error('Another snapshot is being sent. You can keep editing this draft.');
    this.deliveryActive = true;
    this.set({ deliveryBusy: true });
    try {
      return await fn();
    } finally {
      this.deliveryActive = false;
      this.set({ deliveryBusy: false });
    }
  }
  deliveryNotice(message, id, code = null) {
    if (
      !this.snapshot.notice ||
      (this.snapshot.noticeFor === 'outbox' && this.snapshot.noticeRecordId === id)
    )
      this.notify(message, 'outbox', id, code);
  }
  syncHint(message) {
    if (this.snapshot.syncStatus !== message) this.set({ syncStatus: message });
  }
  async loadSyncSettings() {
    const ownerId = this.snapshot.user?.id;
    if (!ownerId) return;
    const saved = await read('sync-settings:' + ownerId);
    if (this.snapshot.user?.id !== ownerId) return;
    const enabled =
      !saved ||
      (saved.kind === 'sync-settings' &&
        saved.ownerId === ownerId &&
        saved.enabled === true);
    this.set({ syncEnabled: enabled });
    if (!enabled)
      this.syncHint(
        'Automatic sync is paused on this device. An already-started send may finish.'
      );
  }
  async setAutomatic(enabled) {
    return this.exclusive(async () => {
      const ownerId = this.snapshot.user?.id;
      if (!ownerId || typeof enabled !== 'boolean')
        throw Error(
          'Open the original owner workspace before changing automatic sync.'
        );
      const previous = this.snapshot.syncEnabled;
      // Reflect the requested checkbox immediately; claim transactions still consult
      // the committed setting. Report persistence only after its transaction completes.
      this.set({
        syncEnabled: enabled,
        syncPreferenceStatus: 'Saving automatic sync preference…'
      });
      try {
        await change(
          'sync-settings:' + ownerId,
          () => ({
            id: 'sync-settings:' + ownerId,
            kind: 'sync-settings',
            ownerId,
            enabled,
            updated: Date.now()
          }),
          ownerId
        );
        this.set({
          syncEnabled: enabled,
          syncPreferenceStatus: 'Automatic sync preference saved on this device.'
        });
        this.syncHint(
          enabled
            ? 'Automatic sync is enabled while this app can run.'
            : 'Automatic sync is paused on this device. An already-started send may finish.'
        );
        this.broadcast();
        return true;
      } catch (error) {
        this.set({
          syncEnabled: previous,
          syncPreferenceStatus:
            'Preference was not saved. The previous setting is retained. ' +
            error.message
        });
        return false;
      }
    });
  }
  async tick() {
    if (
      this.tickBusy ||
      this.snapshot.batchBusy ||
      this.snapshot.busy ||
      this.deliveryActive ||
      !this.snapshot.user ||
      !this.snapshot.ready
    )
      return;
    if (!this.snapshot.syncEnabled) {
      this.syncHint(
        'Automatic sync is paused on this device. An already-started send may finish.'
      );
      return;
    }
    if (!navigator.onLine) {
      this.syncHint(
        'Offline. Saved retry deadlines and snapshots remain on this device.'
      );
      return;
    }
    if (this.storageRetryAt > Date.now()) return;
    const now = Date.now(),
      ownerId = this.snapshot.user.id,
      pending = this.snapshot.outbox
        .filter((row) => due(row, now))
        .sort(
          (a, b) =>
            (a.nextAttemptAt || 0) - (b.nextAttemptAt || 0) || a.queuedAt - b.queuedAt
        );
    if (!pending.length) {
      this.syncHint(
        'No automatic delivery is due. Saved deadlines resume when this app can run.'
      );
      return;
    }
    this.tickBusy = true;
    try {
      if (this.snapshot.needsLogin) {
        if (this.sessionProbeAt > now) return;
        this.sessionProbeAt = now + 30000;
        try {
          await this.checkSession();
        } catch {}
        if (this.snapshot.needsLogin || this.snapshot.user?.id !== ownerId) {
          this.syncHint(
            'Waiting for the original server account. Saved snapshots remain; sign in if requested.'
          );
          return;
        }
      }
      // A manual batch may have started while checkSession was awaiting HTTP.
      // Recheck immediately before synchronously acquiring the delivery guard.
      if (this.snapshot.batchBusy || this.batchStop) return;
      this.syncHint('Sending a frozen snapshot. You can keep editing another draft.');
      try {
        await this.sendOne(pending[0].id, { automatic: true });
      } catch (error) {
        if (!error.deliveryAttemptRecorded) this.storageRetryAt = Date.now() + 30000;
        this.deliveryNotice(error.message, pending[0].id, error.code || null);
      }
    } finally {
      this.tickBusy = false;
      if (!this.snapshot.syncEnabled)
        this.syncHint(
          'Automatic sync is paused on this device. An already-started send may finish.'
        );
      else if (this.snapshot.needsLogin)
        this.syncHint(
          'Waiting for the original server account. Saved snapshots remain; sign in if requested.'
        );
      else
        this.syncHint(
          'Delivery check finished. Saved snapshots and retry deadlines are shown below.'
        );
    }
  }
  async copyQueued(id) {
    return this.exclusive(async () => {
      if (this.snapshot.dirty)
        throw Error('Save current edits before opening a queued copy.');
      const row = await read(id),
        ownerId = this.snapshot.user?.id;
      if (!row || row.kind !== 'submission' || row.ownerId !== ownerId)
        throw Error('Queued snapshot unavailable for this account.');
      this.set({
        draft: { ...this.blank(), form: { ...row.form }, photos: row.photos },
        dirty: true,
        saveStatus: 'Unsaved changes'
      });
      this.notify(
        'Copied to a new draft with a new ID. The original queued snapshot and its server history are unchanged.',
        'outbox'
      );
    });
  }
  async refresh() {
    const ownerId = this.snapshot.user?.id;
    if (!ownerId) return;
    const rows = (await all())
      .filter((row) => row.ownerId === ownerId)
      .sort((a, b) => b.updated - a.updated);
    if (this.snapshot.user?.id !== ownerId) return;
    this.set({
      records: rows.filter((row) => row.kind === 'draft'),
      outbox: rows.filter((row) => row.kind === 'submission')
    });
    // A matching committed receipt resolves only this snapshot's delivery guidance.
    // Never let a different row or a successful send erase a failed-save warning.
    if (this.snapshot.noticeFor === 'outbox' && this.snapshot.noticeRecordId) {
      const row = rows.find(
        (row) =>
          row.id === this.snapshot.noticeRecordId &&
          row.kind === 'submission' &&
          row.status === 'sent' &&
          row.receipt
      );
      if (row) {
        const notice =
          'Server receipt ' +
          row.receipt +
          ' committed on this device. This snapshot is sent.';
        if (this.snapshot.notice !== notice) this.notify(notice, 'outbox', row.id);
      } else {
        const failed = rows.find(
          (row) =>
            row.id === this.snapshot.noticeRecordId &&
            row.kind === 'submission' &&
            ['queued', 'auth', 'blocked'].includes(row.status) &&
            row.error?.message
        );
        if (
          failed &&
          (this.snapshot.notice !== failed.error.message ||
            this.snapshot.noticeCode !== (failed.error.code || null))
        )
          this.notify(
            failed.error.message,
            'outbox',
            failed.id,
            failed.error.code || null
          );
      }
    }
  }
  async reconcile(refresh) {
    if (this.snapshot.busy) {
      // Keep a real update signal until the receiving operation finishes.
      // Owner polling alone does not reload outbox/reference summaries.
      this.reconcilePending ||= refresh;
      return;
    }
    const owner = await read('device-owner');
    if (!this.snapshot.user) {
      this.set({ logoutPending: Boolean(owner?.locked && owner.logoutPending) });
      this.updateLogoutNotice(owner);
      return;
    }
    if (owner?.locked || owner?.user?.id !== this.snapshot.user.id) {
      this.set({ needsLogin: true });
      if (this.snapshot.dirty && this.snapshot.draft) {
        const draft = this.snapshot.draft;
        // A new emergency copy cannot overwrite another tab's accepted revision.
        try {
          await put({
            ...draft,
            id: crypto.randomUUID(),
            revision: 1,
            updated: Date.now()
          });
        } catch {
          throw Error(
            'Another tab locked this workspace, but its unsaved copy could not be saved. Keep this page open and copy your text before leaving.'
          );
        }
      }
      this.set({
        user: null,
        references: null,
        referenceStatus: 'Lists are locked with this workspace.',
        draft: null,
        outbox: [],
        records: [],
        dirty: false,
        needsLogin: true,
        logoutPending: Boolean(owner?.logoutPending)
      });
      this.notify(
        'This workspace was locked in another tab. Saved work stays on the device.'
      );
    } else if (refresh) {
      await this.refresh();
      await this.loadReferences();
      await this.loadSyncSettings();
    }
  }
  dispose() {
    this.batchStop = true;
    clearInterval(this.timer);
    this.channel?.close();
    removeEventListener('online', this.online);
    removeEventListener('offline', this.offline);
    document.removeEventListener('visibilitychange', this.visible);
  }
}
