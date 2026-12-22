/**
 * PocketOffline — IndexedDB Layer (Offline-First Store with Versioned Migrations)
 * Preserves all v1 records cleanly when upgrading to v2.
 * Cloud Dynasty · Infinity Dynasty
 */

import { uuid, computeNextRecurrenceDate } from './utils.js';

export const DB_NAME = 'pocketoffline-v1';
export const DB_VERSION = 2;

let cachedDbPromise = null;
let cachedDbName = null;

function runMigrations(db, tx, oldVersion) {
  // v1 baseline stores (also safely created for fresh installs)
  if (oldVersion < 1) {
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
  }

  // v2 additive migration — NEVER deletes existing v1 records
  if (oldVersion < 2) {
    // Enhance jobs indexes
    if (tx.objectStoreNames.contains('jobs')) {
      const jobs = tx.objectStore('jobs');
      if (!jobs.indexNames.contains('priority')) jobs.createIndex('priority', 'priority', { unique: false });
      if (!jobs.indexNames.contains('customerId')) jobs.createIndex('customerId', 'customerId', { unique: false });
      if (!jobs.indexNames.contains('assignedTo')) jobs.createIndex('assignedTo', 'assignedTo', { unique: false });
      if (!jobs.indexNames.contains('dueDate')) jobs.createIndex('dueDate', 'dueDate', { unique: false });

      // Backfill new defaults on existing v1 job records in-place
      const cursorReq = jobs.openCursor();
      cursorReq.onsuccess = (ev) => {
        const cursor = ev.target.result;
        if (!cursor) return;
        const job = cursor.value || {};
        let changed = false;
        if (!job.priority) { job.priority = 'normal'; changed = true; }
        if (typeof job.archived !== 'boolean') { job.archived = false; changed = true; }
        if (typeof job.version !== 'number') { job.version = 1; changed = true; }
        if (!Array.isArray(job.notesLog)) { job.notesLog = []; changed = true; }
        if (!Array.isArray(job.history)) {
          job.history = [{ id: uuid(), action: 'Migrated from v1 store', at: Date.now() }];
          changed = true;
        }
        if (changed) cursor.update(job);
        cursor.continue();
      };
    }

    // Enhance outbox index
    if (tx.objectStoreNames.contains('outbox')) {
      const outbox = tx.objectStore('outbox');
      if (!outbox.indexNames.contains('jobId')) outbox.createIndex('jobId', 'jobId', { unique: false });
    }

    // Enhance photos index so job attachment lookups avoid full-store scans
    if (tx.objectStoreNames.contains('photos')) {
      const photos = tx.objectStore('photos');
      if (!photos.indexNames.contains('jobId')) photos.createIndex('jobId', 'jobId', { unique: false });
    }

    // New v2 FSM stores
    if (!db.objectStoreNames.contains('customers')) {
      const customers = db.createObjectStore('customers', { keyPath: 'id' });
      customers.createIndex('name', 'name', { unique: false });
      customers.createIndex('updatedAt', 'updatedAt', { unique: false });
    }
    if (!db.objectStoreNames.contains('technicians')) {
      const technicians = db.createObjectStore('technicians', { keyPath: 'id' });
      technicians.createIndex('role', 'role', { unique: false });
      technicians.createIndex('status', 'status', { unique: false });
    }
    if (!db.objectStoreNames.contains('invoices')) {
      const invoices = db.createObjectStore('invoices', { keyPath: 'id' });
      invoices.createIndex('jobId', 'jobId', { unique: false });
      invoices.createIndex('customerId', 'customerId', { unique: false });
      invoices.createIndex('status', 'status', { unique: false });
      invoices.createIndex('updatedAt', 'updatedAt', { unique: false });
    }
    if (!db.objectStoreNames.contains('activity')) {
      const activity = db.createObjectStore('activity', { keyPath: 'id' });
      activity.createIndex('createdAt', 'createdAt', { unique: false });
      activity.createIndex('entityId', 'entityId', { unique: false });
    }
    if (!db.objectStoreNames.contains('locations')) {
      const locations = db.createObjectStore('locations', { keyPath: 'id' });
      locations.createIndex('jobId', 'jobId', { unique: false });
      locations.createIndex('technicianId', 'technicianId', { unique: false });
      locations.createIndex('recordedAt', 'recordedAt', { unique: false });
    }
    if (!db.objectStoreNames.contains('notifications')) {
      const notifications = db.createObjectStore('notifications', { keyPath: 'id' });
      notifications.createIndex('createdAt', 'createdAt', { unique: false });
      notifications.createIndex('read', 'read', { unique: false });
    }
  }
}

export function openDB(name = DB_NAME, version = DB_VERSION) {
  if (cachedDbPromise && cachedDbName === name) {
    return cachedDbPromise;
  }
  cachedDbName = name;
  cachedDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = (e) => {
      runMigrations(e.target.result, e.target.transaction, e.oldVersion || 0);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => {
      console.warn('[db] Upgrade blocked by another open tab');
    };
  });
  return cachedDbPromise;
}

export function resetDBCache() {
  if (cachedDbPromise) {
    cachedDbPromise.then((db) => db.close()).catch(() => {});
  }
  cachedDbPromise = null;
  cachedDbName = null;
}

function tx(db, stores, mode = 'readonly') {
  return db.transaction(stores, mode);
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error('Transaction aborted'));
  });
}

async function putRecord(storeName, record) {
  const db = await openDB();
  const t = tx(db, [storeName], 'readwrite');
  t.objectStore(storeName).put(record);
  await txDone(t);
  return record;
}

async function getRecord(storeName, key) {
  const db = await openDB();
  const result = await reqToPromise(tx(db, [storeName]).objectStore(storeName).get(key));
  return result || null;
}

async function getAllRecords(storeName, sortField = 'updatedAt', desc = true) {
  const db = await openDB();
  const list = (await reqToPromise(tx(db, [storeName]).objectStore(storeName).getAll())) || [];
  if (sortField) {
    list.sort((a, b) => {
      const av = a[sortField] ?? 0;
      const bv = b[sortField] ?? 0;
      return desc ? bv - av : av - bv;
    });
  }
  return list;
}

async function deleteRecord(storeName, key) {
  const db = await openDB();
  const t = tx(db, [storeName], 'readwrite');
  t.objectStore(storeName).delete(key);
  await txDone(t);
}

// ---------- Jobs ----------
export async function putJob(job) {
  const normalized = {
    priority: 'normal',
    archived: false,
    version: 1,
    notesLog: [],
    history: [],
    checklist: [],
    form: {},
    ...job,
    updatedAt: job.updatedAt || Date.now(),
    createdAt: job.createdAt || Date.now()
  };
  return putRecord('jobs', normalized);
}

export const getJob = (id) => getRecord('jobs', id);
export const getAllJobs = () => getAllRecords('jobs', 'updatedAt', true);
export const deleteJob = (id) => deleteRecord('jobs', id);

export async function duplicateJob(id) {
  const original = await getJob(id);
  if (!original) return null;
  const now = Date.now();
  const copy = {
    ...original,
    id: uuid(),
    title: `${original.title} (Copy)`,
    status: 'open',
    syncStatus: 'local',
    remoteId: null,
    signature: null,
    customerSignature: null,
    techSignature: null,
    version: 1,
    archived: false,
    checklist: (original.checklist || []).map((c) => ({ ...c, id: uuid(), done: false })),
    notesLog: [],
    history: [{ id: uuid(), action: `Duplicated from "${original.title}"`, at: now }],
    createdAt: now,
    updatedAt: now
  };
  await putJob(copy);
  return copy;
}

/**
 * Idempotently generate the next scheduled occurrence of a completed recurring job.
 * Returns the newly created job, or null if not recurring or already spawned.
 */
export async function spawnNextRecurringJob(jobId) {
  const job = await getJob(jobId);
  if (!job || !job.recurrence || job.recurrence === 'none' || job.recurrenceSpawnedId) {
    return null;
  }
  const now = Date.now();
  const nextSched = computeNextRecurrenceDate(job.scheduledFor || now, job.recurrence);
  const nextDue = computeNextRecurrenceDate(job.dueDate || job.scheduledFor || now, job.recurrence);
  const nextJob = {
    ...job,
    id: uuid(),
    status: 'open',
    syncStatus: 'local',
    remoteId: null,
    lastSyncedAt: null,
    signature: null,
    customerSignature: null,
    techSignature: null,
    recurrenceSpawnedId: null,
    recurrenceParentId: job.id,
    scheduledFor: nextSched,
    dueDate: nextDue,
    version: 1,
    archived: false,
    checklist: (job.checklist || []).map((c) => ({ ...c, id: uuid(), done: false })),
    notesLog: [],
    history: [{ id: uuid(), action: `Auto-scheduled (${job.recurrence}) from "${job.title}"`, at: now }],
    createdAt: now,
    updatedAt: now
  };
  await putJob(nextJob);
  await putJob({
    ...job,
    recurrenceSpawnedId: nextJob.id,
    updatedAt: now
  });
  return nextJob;
}

// ---------- Outbox ----------
export async function addOutbox(op) {
  const normalized = {
    attempts: 0,
    maxAttempts: 5,
    nextRetryAt: null,
    lastError: null,
    status: 'pending',
    createdAt: Date.now(),
    ...op
  };
  return putRecord('outbox', normalized);
}

export const getOutboxOp = (opId) => getRecord('outbox', opId);
export const getAllOutbox = () => getAllRecords('outbox', 'createdAt', false);
export const deleteOutboxOp = (opId) => deleteRecord('outbox', opId);

export async function getPendingOutbox() {
  const db = await openDB();
  const result = await reqToPromise(tx(db, ['outbox']).objectStore('outbox').index('status').getAll('pending'));
  return (result || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

export async function getOutboxByStatus(status) {
  const db = await openDB();
  const result = await reqToPromise(tx(db, ['outbox']).objectStore('outbox').index('status').getAll(status));
  return (result || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function updateOutboxOp(opId, patch) {
  const db = await openDB();
  const t = tx(db, ['outbox'], 'readwrite');
  const store = t.objectStore('outbox');
  const existing = await reqToPromise(store.get(opId));
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  store.put(updated);
  await txDone(t);
  return updated;
}

export async function markOutboxSynced(opId, extra = {}) {
  return updateOutboxOp(opId, {
    status: 'synced',
    syncedAt: Date.now(),
    lastError: null,
    nextRetryAt: null,
    ...extra
  });
}

export async function clearSyncedOutbox() {
  const db = await openDB();
  const t = tx(db, ['outbox'], 'readwrite');
  const store = t.objectStore('outbox');
  const synced = (await reqToPromise(store.index('status').getAll('synced'))) || [];
  for (const op of synced) {
    store.delete(op.opId);
  }
  await txDone(t);
  return synced.length;
}

// ---------- Photos & Documents ----------
export const putPhoto = (photo) => putRecord('photos', { kind: 'photo', ...photo });
export const deletePhoto = (id) => deleteRecord('photos', id);

export async function getPhotosForJob(jobId) {
  const db = await openDB();
  const store = tx(db, ['photos']).objectStore('photos');
  if (store.indexNames.contains('jobId')) {
    const list = (await reqToPromise(store.index('jobId').getAll(jobId))) || [];
    return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
  const all = (await reqToPromise(store.getAll())) || [];
  return all.filter((p) => p.jobId === jobId).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export const getAllPhotos = () => getAllRecords('photos', 'createdAt', true);

// ---------- Customers ----------
export async function putCustomer(customer) {
  return putRecord('customers', {
    addresses: [],
    assets: [],
    comms: [],
    notes: '',
    ...customer,
    updatedAt: customer.updatedAt || Date.now(),
    createdAt: customer.createdAt || Date.now()
  });
}
export const getCustomer = (id) => getRecord('customers', id);
export const getAllCustomers = () => getAllRecords('customers', 'updatedAt', true);
export const deleteCustomer = (id) => deleteRecord('customers', id);

// ---------- Technicians ----------
export async function putTechnician(tech) {
  return putRecord('technicians', {
    role: 'technician',
    status: 'available',
    hoursPerWeek: 40,
    ...tech,
    updatedAt: tech.updatedAt || Date.now(),
    createdAt: tech.createdAt || Date.now()
  });
}
export const getTechnician = (id) => getRecord('technicians', id);
export const getAllTechnicians = () => getAllRecords('technicians', 'name', false);
export const deleteTechnician = (id) => deleteRecord('technicians', id);

// ---------- Invoices & Estimates ----------
export async function putInvoice(invoice) {
  return putRecord('invoices', {
    docType: 'invoice',
    status: 'draft',
    items: [],
    payments: [],
    taxRate: 0,
    discountType: 'amount',
    discountValue: 0,
    ...invoice,
    updatedAt: invoice.updatedAt || Date.now(),
    createdAt: invoice.createdAt || Date.now()
  });
}
export const getInvoice = (id) => getRecord('invoices', id);
export const getAllInvoices = () => getAllRecords('invoices', 'updatedAt', true);
export const deleteInvoice = (id) => deleteRecord('invoices', id);

// ---------- Activity Log ----------
export async function logActivity({ type = 'info', entityType = 'system', entityId = null, message, actor = 'Local User' }) {
  const entry = {
    id: uuid(),
    type,
    entityType,
    entityId,
    message: String(message || ''),
    actor,
    createdAt: Date.now()
  };
  await putRecord('activity', entry);
  return entry;
}

export async function getRecentActivity(limit = 40) {
  const list = await getAllRecords('activity', 'createdAt', true);
  return list.slice(0, limit);
}

// ---------- Location History (Consent-Gated) ----------
export async function putLocationEntry(entry) {
  return putRecord('locations', {
    id: uuid(),
    recordedAt: Date.now(),
    ...entry
  });
}

export async function getLocationsForJob(jobId) {
  const db = await openDB();
  const list = (await reqToPromise(tx(db, ['locations']).objectStore('locations').index('jobId').getAll(jobId))) || [];
  return list.sort((a, b) => (b.recordedAt || 0) - (a.recordedAt || 0));
}

export const getAllLocations = () => getAllRecords('locations', 'recordedAt', true);

// ---------- Notifications ----------
export async function addNotification({ title, body = '', level = 'info', entityType = null, entityId = null }) {
  return putRecord('notifications', {
    id: uuid(),
    title: String(title || 'Notification'),
    body: String(body || ''),
    level,
    entityType,
    entityId,
    read: false,
    createdAt: Date.now()
  });
}

export const getAllNotifications = () => getAllRecords('notifications', 'createdAt', true);

export async function markNotificationRead(id) {
  const rec = await getRecord('notifications', id);
  if (!rec) return null;
  rec.read = true;
  return putRecord('notifications', rec);
}

export async function markAllNotificationsRead() {
  const all = await getAllNotifications();
  const db = await openDB();
  const t = tx(db, ['notifications'], 'readwrite');
  const store = t.objectStore('notifications');
  for (const n of all) {
    if (!n.read) {
      store.put({ ...n, read: true });
    }
  }
  await txDone(t);
}

export async function clearNotifications() {
  const db = await openDB();
  const t = tx(db, ['notifications'], 'readwrite');
  t.objectStore('notifications').clear();
  await txDone(t);
}

// ---------- Meta / Settings ----------
export async function setMeta(key, value) {
  return putRecord('meta', { key, value, updatedAt: Date.now() });
}

export async function getMeta(key, fallback = null) {
  const rec = await getRecord('meta', key);
  return rec ? rec.value : fallback;
}

// ---------- Storage Quota ----------
export async function getStorageEstimate() {
  if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const est = await navigator.storage.estimate();
      const usage = est.usage || 0;
      const quota = est.quota || 0;
      const persisted = typeof navigator.storage.persisted === 'function'
        ? await navigator.storage.persisted()
        : false;
      return {
        usage,
        quota,
        percent: quota > 0 ? Math.min(100, Math.round((usage / quota) * 1000) / 10) : 0,
        persisted
      };
    } catch {
      return { usage: 0, quota: 0, percent: 0, persisted: false };
    }
  }
  return { usage: 0, quota: 0, percent: 0, persisted: false };
}

// ---------- Backup & Restore ----------
const BACKUP_STORES = ['jobs', 'outbox', 'photos', 'customers', 'technicians', 'invoices', 'activity', 'locations', 'notifications', 'meta'];

export async function exportBackup() {
  const db = await openDB();
  const data = {};
  for (const storeName of BACKUP_STORES) {
    if (db.objectStoreNames.contains(storeName)) {
      data[storeName] = (await reqToPromise(tx(db, [storeName]).objectStore(storeName).getAll())) || [];
    } else {
      data[storeName] = [];
    }
  }
  return {
    app: 'PocketOffline',
    schemaVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    data
  };
}

export function validateBackupPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid backup file: expected JSON object.' };
  }
  if (payload.app !== 'PocketOffline' || !payload.data || typeof payload.data !== 'object') {
    return { ok: false, error: 'Not a recognized PocketOffline backup archive.' };
  }
  for (const key of Object.keys(payload.data)) {
    if (BACKUP_STORES.includes(key) && !Array.isArray(payload.data[key])) {
      return { ok: false, error: `Invalid collection format for "${key}".` };
    }
  }
  return { ok: true };
}

export async function importBackup(payload, { mode = 'merge' } = {}) {
  const check = validateBackupPayload(payload);
  if (!check.ok) throw new Error(check.error);

  const db = await openDB();
  const activeStores = BACKUP_STORES.filter((s) => db.objectStoreNames.contains(s));
  const t = tx(db, activeStores, 'readwrite');
  const counts = {};

  for (const storeName of activeStores) {
    const store = t.objectStore(storeName);
    const items = payload.data[storeName];
    if (!Array.isArray(items)) continue;
    if (mode === 'replace') {
      store.clear();
    }
    let count = 0;
    for (const item of items) {
      if (item && typeof item === 'object') {
        const keyPath = store.keyPath;
        if (typeof keyPath === 'string' && keyPath in item && item[keyPath] !== undefined) {
          store.put(item);
          count++;
        }
      }
    }
    counts[storeName] = count;
  }

  await txDone(t);
  return counts;
}

export async function wipeAllData() {
  const db = await openDB();
  const activeStores = BACKUP_STORES.filter((s) => db.objectStoreNames.contains(s));
  const t = tx(db, activeStores, 'readwrite');
  for (const storeName of activeStores) {
    t.objectStore(storeName).clear();
  }
  await txDone(t);
}

export { uuid };
