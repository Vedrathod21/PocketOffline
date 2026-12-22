/**
 * Comprehensive verification suite for PocketOffline v2
 * Tests real modules: utils.js, db.js (including v1->v2 migration), and sync.js
 * Run: npm run test:unit
 */

import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';

import {
  uuid,
  escapeHtml,
  safeImageDataUrl,
  safeAttachmentDataUrl,
  safeHttpUrl,
  csvEscape,
  calculateInvoiceTotals,
  haversineKm,
  isJobOverdue,
  validateAttachmentFile,
  buildMultiStopRouteUrl,
  computeNextRecurrenceDate
} from '../../public/js/utils.js';

import {
  DB_NAME,
  openDB,
  resetDBCache,
  putJob,
  getJob,
  getAllJobs,
  duplicateJob,
  spawnNextRecurringJob,
  putCustomer,
  getAllCustomers,
  putTechnician,
  getAllTechnicians,
  putInvoice,
  getAllInvoices,
  putPhoto,
  getPhotosForJob,
  addOutbox,
  getPendingOutbox,
  exportBackup,
  validateBackupPayload,
  importBackup,
  wipeAllData
} from '../../public/js/db.js';

import {
  computeBackoffMs,
  detectConflict,
  queueSyncOp,
  processOutbox,
  retryOutboxOp,
  resolveConflictOp,
  getOutboxSummary
} from '../../public/js/sync.js';

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log('  ✓', name);
    passed++;
  } catch (e) {
    console.error('  ✗', name, '—', e.message);
    failed++;
  }
}

console.log('\nPocketOffline v2 · Full Module Verification Suite\n');

// 1. Utility & Security checks
await test('escapeHtml sanitizes HTML special characters', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
});

await test('safeImageDataUrl accepts PNG/JPEG and blocks SVG/javascript', () => {
  assert.ok(safeImageDataUrl('data:image/png;base64,iVBORw0KGgo='));
  assert.equal(safeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(safeImageDataUrl('javascript:alert(1)'), '');
});

await test('safeAttachmentDataUrl allows PDF and blocks HTML', () => {
  assert.ok(safeAttachmentDataUrl('data:application/pdf;base64,JVBERi0='));
  assert.equal(safeAttachmentDataUrl('data:text/html;base64,PGgxPg=='), '');
});

await test('safeHttpUrl rejects javascript and data schemes', () => {
  assert.equal(safeHttpUrl('https://www.google.com/maps'), 'https://www.google.com/maps');
  assert.equal(safeHttpUrl('javascript:void(0)'), '');
});

await test('csvEscape prevents formula injection', () => {
  assert.equal(csvEscape('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(csvEscape('Hello, World'), '"Hello, World"');
});

await test('calculateInvoiceTotals computes subtotal, percent discount, tax & total', () => {
  const res = calculateInvoiceTotals({
    items: [{ qty: 2, unitPrice: 100 }, { qty: 1, unitPrice: 50 }],
    discountType: 'percent',
    discountValue: 10,
    taxRate: 10
  });
  assert.equal(res.subtotal, 250);
  assert.equal(res.discount, 25);
  assert.equal(res.taxableBase, 225);
  assert.equal(res.tax, 22.5);
  assert.equal(res.total, 247.5);
});

await test('haversineKm computes distance between SF and Oakland accurately', () => {
  const dist = haversineKm(37.7749, -122.4194, 37.8044, -122.2712);
  assert.ok(dist > 12 && dist < 15, `Unexpected distance: ${dist}`);
});

await test('validateAttachmentFile validates allowed types and size cap', () => {
  assert.equal(validateAttachmentFile({ type: 'image/jpeg', size: 1024 }).ok, true);
  assert.equal(validateAttachmentFile({ type: 'application/pdf', size: 1024 }).kind, 'document');
  assert.equal(validateAttachmentFile({ type: 'application/x-msdownload', size: 100 }).ok, false);
});

await test('isJobOverdue ignores completed and archived jobs', () => {
  assert.equal(isJobOverdue({ status: 'open', archived: false, dueDate: Date.now() - 86_400_000 }), true);
  assert.equal(isJobOverdue({ status: 'complete', archived: false, dueDate: Date.now() - 86_400_000 }), false);
  assert.equal(isJobOverdue({ status: 'open', archived: true, dueDate: Date.now() - 86_400_000 }), false);
});

// 2. Non-destructive v1 -> v2 IndexedDB Migration test
await test('v1 to v2 migration preserves existing v1 job and backfills v2 defaults', async () => {
  resetDBCache();
  await new Promise((resolve, reject) => {
    const del = indexedDB.deleteDatabase(DB_NAME);
    del.onsuccess = resolve;
    del.onerror = () => reject(del.error);
  });

  // Seed legacy v1 schema manually
  await new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      const jobs = db.createObjectStore('jobs', { keyPath: 'id' });
      jobs.createIndex('status', 'status', { unique: false });
      jobs.createIndex('updatedAt', 'updatedAt', { unique: false });
      const outbox = db.createObjectStore('outbox', { keyPath: 'opId' });
      outbox.createIndex('createdAt', 'createdAt', { unique: false });
      outbox.createIndex('status', 'status', { unique: false });
      db.createObjectStore('photos', { keyPath: 'id' });
      db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const db = req.result;
      const t = db.transaction(['jobs', 'photos'], 'readwrite');
      t.objectStore('jobs').put({
        id: 'legacy-1',
        title: 'Legacy HVAC Visit',
        client: 'Old Client',
        status: 'open',
        syncStatus: 'local',
        checklist: [{ id: 'c1', text: 'Check filter', done: true }],
        form: { notes: 'v1 note' },
        createdAt: 1000,
        updatedAt: 2000
      });
      t.objectStore('photos').put({ id: 'p-legacy', jobId: 'legacy-1', dataUrl: 'data:image/png;base64,AA==', createdAt: 2000 });
      t.oncomplete = () => {
        db.close();
        resolve();
      };
      t.onerror = () => reject(t.error);
    };
    req.onerror = () => reject(req.error);
  });

  // Now open via v2 openDB()
  const db = await openDB();
  assert.ok(db.objectStoreNames.contains('customers'));
  assert.ok(db.objectStoreNames.contains('technicians'));
  assert.ok(db.objectStoreNames.contains('invoices'));
  assert.ok(db.objectStoreNames.contains('locations'));
  assert.ok(db.objectStoreNames.contains('notifications'));

  const migrated = await getJob('legacy-1');
  assert.equal(migrated.title, 'Legacy HVAC Visit');
  assert.equal(migrated.form.notes, 'v1 note');
  assert.equal(migrated.priority, 'normal');
  assert.equal(migrated.archived, false);
  assert.equal(migrated.version, 1);
  assert.ok(Array.isArray(migrated.notesLog));
  assert.ok(migrated.history.length >= 1);

  const photos = await getPhotosForJob('legacy-1');
  assert.equal(photos.length, 1);
  assert.equal(photos[0].id, 'p-legacy');
});

// 3. CRUD & Backup/Restore tests
await test('CRUD works across jobs, customers, technicians, invoices, and duplicateJob', async () => {
  await wipeAllData();
  await putCustomer({ id: 'c-t1', name: 'Acme Plant' });
  await putTechnician({ id: 't-t1', name: 'Sam Rivera', role: 'technician' });
  await putJob({ id: 'j-t1', title: 'Pump Repair', client: 'Acme Plant', customerId: 'c-t1', assignedTo: 't-t1', checklist: [{ id: '1', text: 'Drain line', done: true }] });
  await putInvoice({ id: 'inv-t1', number: 'INV-900', docType: 'invoice', customerId: 'c-t1', items: [{ qty: 2, unitPrice: 120 }], taxRate: 5 });
  await putPhoto({ id: 'ph-1', jobId: 'j-t1', name: 'pump.jpg', dataUrl: 'data:image/jpeg;base64,AA==' });

  const copy = await duplicateJob('j-t1');
  assert.equal(copy.checklist[0].done, false);
  assert.notEqual(copy.id, 'j-t1');

  assert.equal((await getAllCustomers()).length, 1);
  assert.equal((await getAllTechnicians()).length, 1);
  assert.equal((await getAllJobs()).length, 2);
  assert.equal((await getAllInvoices()).length, 1);
  assert.equal((await getPhotosForJob('j-t1')).length, 1);
});

await test('Backup export, validation, and restore (replace mode) round-trip', async () => {
  const archive = await exportBackup();
  assert.equal(validateBackupPayload(archive).ok, true);
  assert.equal(validateBackupPayload({ app: 'Other', data: {} }).ok, false);

  await wipeAllData();
  assert.equal((await getAllJobs()).length, 0);

  const counts = await importBackup(archive, { mode: 'replace' });
  assert.equal(counts.jobs, 2);
  assert.equal((await getAllJobs()).length, 2);
});

// 4. Sync Engine tests (backoff, failure retry, conflict detection & resolution)
await test('computeBackoffMs doubles exponentially and caps at 5 minutes', () => {
  assert.equal(computeBackoffMs(1, 2000), 2000);
  assert.equal(computeBackoffMs(2, 2000), 4000);
  assert.equal(computeBackoffMs(3, 2000), 8000);
  assert.equal(computeBackoffMs(20, 2000), 300_000);
});

await test('detectConflict flags stale baseVersion operations', () => {
  const conflict = detectConflict({ opId: 'o1', baseVersion: 1 }, { id: 'j1', version: 3 });
  assert.ok(conflict);
  assert.equal(detectConflict({ opId: 'o1', baseVersion: 3 }, { id: 'j1', version: 3 }), null);
});

await test('processOutbox retries, handles failure, detects conflict, and resolves cleanly', async () => {
  await wipeAllData();
  await putJob({ id: 'sj-1', title: 'Valve Swap', client: 'Site A', version: 1, status: 'open', syncStatus: 'local' });

  // Queue op at v1, then simulate failing transport
  const op = await queueSyncOp({ type: 'COMPLETE_JOB', jobId: 'sj-1', baseVersion: 1, payload: { title: 'Valve Swap' } });
  const failRes = await processOutbox({
    forceRetryDue: true,
    transport: async () => { throw new Error('Simulated 503'); }
  });
  assert.equal(failRes.failed, 1);
  assert.equal((await getPendingOutbox()).length, 1);

  // Advance job version to trigger conflict on next sync
  const j = await getJob('sj-1');
  j.version = 2;
  await putJob(j);

  const conflictRes = await processOutbox({
    forceRetryDue: true,
    transport: async () => ({ ok: true, remoteId: 'rem_1' })
  });
  assert.equal(conflictRes.conflicts, 1);

  // Resolve conflict with keep_local and confirm synced
  await resolveConflictOp(op.opId, 'keep_local');
  const summary = await getOutboxSummary();
  assert.equal(summary.conflict, 0);
  assert.equal(summary.synced, 1);

  // Also test manual retry of a terminally failed op
  const op2 = await addOutbox({ opId: uuid(), type: 'UPDATE_JOB', jobId: 'sj-1', status: 'failed', attempts: 5, maxAttempts: 5 });
  await retryOutboxOp(op2.opId);
  const summaryAfter = await getOutboxSummary();
  assert.equal(summaryAfter.failed, 0);
  assert.equal(summaryAfter.synced, 2);
});

await test('computeNextRecurrenceDate and spawnNextRecurringJob are idempotent', async () => {
  await wipeAllData();
  const base = new Date(2026, 0, 15, 12, 0, 0).getTime();
  const nextWeekly = new Date(computeNextRecurrenceDate(base, 'weekly'));
  assert.equal(nextWeekly.getDate(), 22);
  const nextQuarterly = new Date(computeNextRecurrenceDate(base, 'quarterly'));
  assert.equal(nextQuarterly.getMonth(), 3);

  await putJob({
    id: 'rec-1',
    title: 'Quarterly PM',
    client: 'Tower A',
    recurrence: 'quarterly',
    scheduledFor: base,
    dueDate: base,
    status: 'complete',
    checklist: [{ id: 'c1', text: 'Replace belt', done: true }]
  });
  const first = await spawnNextRecurringJob('rec-1');
  assert.ok(first);
  assert.equal(first.status, 'open');
  assert.equal(first.checklist[0].done, false);
  assert.equal(first.recurrenceParentId, 'rec-1');

  // Calling again must NOT duplicate
  const second = await spawnNextRecurringJob('rec-1');
  assert.equal(second, null);
  assert.equal((await getAllJobs()).length, 2);
});

await test('buildMultiStopRouteUrl builds safe Google Maps multi-stop URLs', () => {
  const url = buildMultiStopRouteUrl([
    { status: 'open', archived: false, lat: 37.78, lng: -122.4 },
    { status: 'in_progress', archived: false, address: '1800 County Rd 14' },
    { status: 'complete', archived: false, address: 'Ignored Completed' }
  ]);
  assert.ok(url.startsWith('https://www.google.com/maps/dir/?api=1&destination='));
  assert.ok(url.includes('waypoints='));
  assert.ok(!url.includes('Ignored'));
});

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
