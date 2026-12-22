/**
 * PocketOffline — IndexedDB layer (offline-first store)
 * Cloud Dynasty · Infinity Dynasty
 */

const DB_NAME = 'pocketoffline-v1';
const DB_VERSION = 1;

export function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('jobs')) {
        const jobs = db.createObjectStore('jobs', { keyPath: 'id' });
        jobs.createIndex('status', 'status', { unique: false });
        jobs.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('outbox')) {
        const outbox = db.createObjectStore('outbox', { keyPath: 'opId' });
        outbox.createIndex('createdAt', 'createdAt', { unique: false });
        outbox.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains('photos')) {
        db.createObjectStore('photos', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, stores, mode = 'readonly') {
  return db.transaction(stores, mode);
}

export async function putJob(job) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = tx(db, ['jobs'], 'readwrite');
    t.objectStore('jobs').put(job);
    t.oncomplete = () => resolve(job);
    t.onerror = () => reject(t.error);
  });
}

export async function getJob(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = tx(db, ['jobs']).objectStore('jobs').get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllJobs() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = tx(db, ['jobs']).objectStore('jobs').getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteJob(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = tx(db, ['jobs'], 'readwrite');
    t.objectStore('jobs').delete(id);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

export async function addOutbox(op) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = tx(db, ['outbox'], 'readwrite');
    t.objectStore('outbox').put(op);
    t.oncomplete = () => resolve(op);
    t.onerror = () => reject(t.error);
  });
}

export async function getPendingOutbox() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = tx(db, ['outbox']).objectStore('outbox').index('status').getAll('pending');
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function markOutboxSynced(opId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = tx(db, ['outbox'], 'readwrite');
    const store = t.objectStore('outbox');
    const getReq = store.get(opId);
    getReq.onsuccess = () => {
      const op = getReq.result;
      if (op) {
        op.status = 'synced';
        op.syncedAt = Date.now();
        store.put(op);
      }
    };
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

export async function clearSyncedOutbox() {
  const db = await openDB();
  const pending = await getPendingOutbox();
  // keep only pending; remove synced for cleanliness
  return new Promise(async (resolve, reject) => {
    const all = await new Promise((res, rej) => {
      const r = tx(db, ['outbox']).objectStore('outbox').getAll();
      r.onsuccess = () => res(r.result || []);
      r.onerror = () => rej(r.error);
    });
    const t = tx(db, ['outbox'], 'readwrite');
    const store = t.objectStore('outbox');
    all.filter(o => o.status === 'synced').forEach(o => store.delete(o.opId));
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

export async function putPhoto(photo) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = tx(db, ['photos'], 'readwrite');
    t.objectStore('photos').put(photo);
    t.oncomplete = () => resolve(photo);
    t.onerror = () => reject(t.error);
  });
}

export async function getPhotosForJob(jobId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = tx(db, ['photos']).objectStore('photos').getAll();
    req.onsuccess = () => {
      const all = req.result || [];
      resolve(all.filter(p => p.jobId === jobId));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function setMeta(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = tx(db, ['meta'], 'readwrite');
    t.objectStore('meta').put({ key, value });
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

export async function getMeta(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = tx(db, ['meta']).objectStore('meta').get(key);
    req.onsuccess = () => resolve(req.result ? req.result.value : null);
    req.onerror = () => reject(req.error);
  });
}

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
