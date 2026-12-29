import { all, read, put, change } from './storage.js';
import { withIdentityLock } from './identity.js';

const empty = () => ({ title: '', notes: '' });
export class Fieldnotes {
  constructor() {
    this.listeners = new Set();
    this.snapshot = {
      ready: false,
      storageError: false,
      logoutPending: false,
      user: null,
      needsLogin: true,
      draft: null,
      dirty: false,
      busy: false,
      saveStatus: 'Not saved yet',
      notice: '',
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
  notify(notice) {
    this.set({ notice });
  }
  broadcast() {
    this.channel?.postMessage({ changed: true });
  }
  async safe(fn) {
    try {
      return await fn();
    } catch (error) {
      this.notify(error.message || 'The operation did not complete.');
    }
  }
  async exclusive(fn) {
    if (this.snapshot.busy) throw Error('Wait for the current local operation.');
    this.set({ busy: true });
    try {
      return await fn();
    } finally {
      this.set({ busy: false });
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
      throw Error('Could not reach the server. Local save status is shown separately.');
    }
    const data = await response.json();
    if (data.csrfToken) this.csrf = data.csrfToken;
    if (!response.ok) {
      if (data.error?.code === 'csrf' && retry) {
        await this.api('session');
        return this.api(route, body, false);
      }
      throw Error(data.error?.message || 'The server request did not complete.');
    }
    return data;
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
          this.set({ ready: true, storageError: false, notice: '' });
        })
      );
      if (!this.timer) {
        this.timer = setInterval(() => this.safe(() => this.reconcile(false)), 1000);
        this.online = () =>
          this.safe(async () => {
            await this.flushLogout();
            await this.checkSession();
          });
        this.offline = () => this.set({ needsLogin: true });
        this.visible = () => {
          if (!document.hidden) this.safe(() => this.reconcile(true));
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
      throw Error(
        'This single-account workspace belongs to another account. Sign in to its original account; saved work cannot transfer.'
      );
    }
    if (owner?.locked && !authenticated)
      throw Error('Sign in to unlock the saved workspace.');
    await put({ id: 'device-owner', user, locked: false, logoutPending: false });
    const active = this.snapshot.user?.id === user.id ? this.snapshot.draft : null;
    this.set({ user, needsLogin: !authenticated, logoutPending: false });
    await this.refresh();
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
      const data = await this.api('session');
      if (!data.user) {
        this.set({ needsLogin: true });
        return;
      }
      await this.enter(data.user, true);
    });
  }
  async login(username, password) {
    return this.exclusive(async () => {
      if (this.snapshot.dirty) await this.save();
      return withIdentityLock(async () => {
        try {
          await this.finishLogout();
        } catch {}
        await this.api('session');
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
        this.notify('Signed in. Saved drafts remain on this device.');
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
          draft: null,
          records: [],
          dirty: false,
          needsLogin: true,
          logoutPending: Boolean(owner)
        });
        this.broadcast();
        try {
          await this.finishLogout();
          this.notify('Signed out. Saved drafts are locked for this account.');
        } catch {
          this.notify('Locked on this device. Reconnect and retry server sign-out.');
        }
      });
    });
  }
  async finishLogout() {
    const owner = await read('device-owner');
    if (!owner?.locked || !owner.logoutPending) {
      this.set({ logoutPending: false });
      return;
    }
    await this.api('session');
    await this.api('logout', {});
    await change('device-owner', (row) =>
      row?.locked ? { ...row, logoutPending: false } : undefined
    );
    this.set({ logoutPending: false });
    this.broadcast();
  }
  flushLogout() {
    return withIdentityLock(() => this.finishLogout());
  }
  edit(field, value) {
    if (
      this.snapshot.busy ||
      !this.snapshot.draft ||
      !['title', 'notes'].includes(field)
    )
      return;
    this.set({
      draft: {
        ...this.snapshot.draft,
        form: { ...this.snapshot.draft.form, [field]: value }
      },
      dirty: true,
      saveStatus: 'Unsaved changes'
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
      if (error.name === 'QuotaExceededError')
        throw Error(
          'Device storage is full. Keep this page open and copy your text; free space and retry.'
        );
      throw error;
    }
    this.set({ draft: next, dirty: false, saveStatus: 'Saved on this device' });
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
      this.notify('Saved a separate draft. The original remains intact.');
    });
  }
  async newDraft() {
    if (this.snapshot.busy) return;
    if (this.snapshot.dirty)
      throw Error('Save the current text before starting another draft.');
    this.set({ draft: this.blank(), dirty: false, saveStatus: 'Not saved yet' });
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
  async refresh() {
    if (!this.snapshot.user) return;
    this.set({
      records: (await all())
        .filter((row) => row.kind === 'draft' && row.ownerId === this.snapshot.user.id)
        .sort((a, b) => b.updated - a.updated)
    });
  }
  async reconcile(refresh) {
    if (this.snapshot.busy) return;
    const owner = await read('device-owner');
    if (!this.snapshot.user) {
      this.set({ logoutPending: Boolean(owner?.locked && owner.logoutPending) });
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
        draft: null,
        records: [],
        dirty: false,
        needsLogin: true,
        logoutPending: Boolean(owner?.logoutPending)
      });
      this.notify(
        'This workspace was locked in another tab. Saved work stays on the device.'
      );
    } else if (refresh) await this.refresh();
  }
  dispose() {
    clearInterval(this.timer);
    this.channel?.close();
    removeEventListener('online', this.online);
    removeEventListener('offline', this.offline);
    document.removeEventListener('visibilitychange', this.visible);
  }
}
