let opened;
function database() {
  if (opened) return opened;
  const pending = new Promise((resolve, reject) => {
    const request = indexedDB.open('fieldnotes-kit-v1', 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      const records = db.objectStoreNames.contains('records')
        ? request.transaction.objectStore('records')
        : db.createObjectStore('records', { keyPath: 'id' });
      const summaries = db.createObjectStore('record_summaries', { keyPath: 'id' });
      const cursor = records.openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (row) {
          summaries.put(summary(row.value));
          row.continue();
        }
      };
    };
    let abandoned = false;
    request.onsuccess = () => {
      if (abandoned) {
        request.result.close();
        return;
      }
      request.result.onversionchange = () => {
        request.result.close();
        if (opened === pending) opened = null;
      };
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error || Error('Local storage could not open.'));
    };
    request.onblocked = () => {
      abandoned = true;
      reject(Error('Close older Fieldnotes tabs, then retry opening local storage.'));
    };
  });
  opened = pending;
  pending.catch(() => {
    if (opened === pending) opened = null;
  });
  return pending;
}
export async function all() {
  const db = await database();
  return new Promise((resolve, reject) => {
    const q = db
      .transaction('record_summaries')
      .objectStore('record_summaries')
      .getAll();
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}
export async function read(id) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const q = db.transaction('records').objectStore('records').get(id);
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}
export async function change(id, update, ownerId = null, requireAutomatic = false) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['records', 'record_summaries'], 'readwrite'),
      store = tx.objectStore('records'),
      summaries = tx.objectStore('record_summaries');
    let value, failure;
    const loadRecord = () => {
      const q = store.get(id);
      q.onsuccess = () => {
        try {
          value = update(q.result);
          if (value?.then)
            throw Error('Local transaction callbacks must be synchronous.');
          if (value !== undefined) {
            store.put(value);
            summaries.put(summary(value));
          }
        } catch (e) {
          failure = e;
          tx.abort();
        }
      };
    };
    const loadAllowed = () => {
      if (!requireAutomatic) return loadRecord();
      const preferences = store.get('sync-settings:' + ownerId);
      preferences.onsuccess = () => {
        const saved = preferences.result;
        if (
          !saved ||
          (saved.kind === 'sync-settings' &&
            saved.ownerId === ownerId &&
            saved.enabled === true)
        )
          loadRecord();
        // A paused or malformed preference does not acquire a send lease.
      };
    };
    if (ownerId === null) loadAllowed();
    else {
      const ownerRequest = store.get('device-owner');
      ownerRequest.onsuccess = () => {
        if (ownerRequest.result?.user?.id !== ownerId || ownerRequest.result.locked) {
          failure = Error(
            'This saved workspace is locked. Sign in to its account before saving.'
          );
          tx.abort();
        } else loadAllowed();
      };
    }
    tx.oncomplete = () => resolve(value);
    tx.onabort = tx.onerror = () =>
      reject(failure || tx.error || Error('Local save failed.'));
  });
}
export const put = (value) => change(value.id, () => value);

// Queue lists never clone or return image bytes; only selected drafts/uploads load them.
function summary(row) {
  const form = row.form ? { ...row.form, notes: '' } : undefined;
  if (form) row = { ...row, form };
  return row.photos
    ? {
        ...row,
        photos: row.photos.map((photo) => ({
          id: photo.id,
          name: photo.name,
          type: photo.type,
          size: photo.bytes?.byteLength || photo.size || 0
        }))
      }
    : row;
}

// Reference payloads never enter record_summaries or force draft-list binary reads.
export async function putReferenceSet(ownerId, value) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('records', 'readwrite'),
      store = tx.objectStore('records');
    let failure;
    const owner = store.get('device-owner');
    owner.onsuccess = () => {
      try {
        if (
          owner.result?.user?.id !== ownerId ||
          owner.result.locked ||
          value.ownerId !== ownerId ||
          value.id !== 'refs:' + ownerId ||
          value.kind !== 'references'
        )
          throw Error(
            'This workspace was locked or changed account. Sign in to its original account before updating lists.'
          );
        store.put(value);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(value);
    tx.onabort = tx.onerror = () =>
      reject(failure || tx.error || Error('Reference lists were not saved.'));
  });
}
