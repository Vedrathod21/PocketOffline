import 'fake-indexeddb/auto';
import { describe, test, expect, beforeEach } from '@jest/globals';

import {
  escapeHtml,
  safeImageDataUrl,
  safeAttachmentDataUrl,
  safeHttpUrl,
  csvEscape,
  calculateInvoiceTotals,
  haversineKm,
  isJobOverdue,
  buildMultiStopRouteUrl,
  computeNextRecurrenceDate
} from '../../public/js/utils.js';

import {
  putJob,
  getJob,
  getAllJobs,
  duplicateJob,
  spawnNextRecurringJob,
  putInvoice,
  getInvoice,
  getAllInvoices,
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
  resolveConflictOp,
  getOutboxSummary
} from '../../public/js/sync.js';

beforeEach(async () => {
  await wipeAllData();
});

describe('Security & utility safeguards', () => {
  test('escapes HTML and rejects unsafe data/URL schemes', () => {
    expect(escapeHtml('<img onerror=x>')).toBe('&lt;img onerror=x&gt;');
    expect(safeImageDataUrl('data:image/svg+xml;base64,AA==')).toBe('');
    expect(safeImageDataUrl('data:image/png;base64,AA==')).toBe('data:image/png;base64,AA==');
    expect(safeAttachmentDataUrl('data:text/html;base64,AA==')).toBe('');
    expect(safeHttpUrl('javascript:alert(1)')).toBe('');
    expect(csvEscape('=1+1')).toBe("'=1+1");
  });

  test('computes invoice totals deterministically', () => {
    const totals = calculateInvoiceTotals({
      items: [{ qty: 3, unitPrice: 120 }],
      discountType: 'amount',
      discountValue: 60,
      taxRate: 10
    });
    expect(totals).toEqual({
      subtotal: 360,
      discount: 60,
      taxableBase: 300,
      tax: 30,
      total: 330
    });
  });

  test('calculates distance and multi-stop route URLs', () => {
    const km = haversineKm(37.7749, -122.4194, 37.8044, -122.2712);
    expect(km).toBeGreaterThan(12);
    expect(km).toBeLessThan(15);

    const route = buildMultiStopRouteUrl([
      { status: 'open', archived: false, lat: 37.78, lng: -122.4 },
      { status: 'in_progress', archived: false, address: '1800 County Rd 14' }
    ]);
    expect(route).toContain('https://www.google.com/maps/dir/?api=1&destination=');
    expect(route).toContain('waypoints=');
  });
});

describe('IndexedDB persistence, recurrence & backup', () => {
  test('duplicates and spawns recurring jobs idempotently', async () => {
    const base = new Date(2026, 2, 10, 12, 0, 0).getTime();
    await putJob({
      id: 'j-rec',
      title: 'Filter Check',
      client: 'Meridian',
      recurrence: 'monthly',
      scheduledFor: base,
      dueDate: base,
      checklist: [{ id: 'c1', text: 'Swap filter', done: true }]
    });

    const dup = await duplicateJob('j-rec');
    expect(dup.id).not.toBe('j-rec');
    expect(dup.checklist[0].done).toBe(false);

    const next = await spawnNextRecurringJob('j-rec');
    expect(next).not.toBeNull();
    expect(new Date(next.scheduledFor).getMonth()).toBe(3);
    expect(await spawnNextRecurringJob('j-rec')).toBeNull();
    expect(computeNextRecurrenceDate(base, 'none')).toBeNull();
  });

  test('exports, validates, and restores backup archives', async () => {
    await putJob({ id: 'b1', title: 'Backup Job', client: 'Client X' });
    await putInvoice({ id: 'i1', number: 'INV-1', docType: 'invoice', items: [{ qty: 1, unitPrice: 99 }] });
    const archive = await exportBackup();
    expect(validateBackupPayload(archive).ok).toBe(true);
    expect(validateBackupPayload({ app: 'invalid' }).ok).toBe(false);

    await wipeAllData();
    expect(await getAllJobs()).toHaveLength(0);

    await importBackup(archive, { mode: 'replace' });
    expect(await getJob('b1')).not.toBeNull();
    expect(await getInvoice('i1')).not.toBeNull();
    expect(await getAllInvoices()).toHaveLength(1);
  });
});

describe('Sync engine resilience & conflict resolution', () => {
  test('applies exponential backoff and resolves version conflicts', async () => {
    expect(computeBackoffMs(1, 1000)).toBe(1000);
    expect(computeBackoffMs(4, 1000)).toBe(8000);
    expect(computeBackoffMs(30, 1000)).toBe(300_000);

    await putJob({ id: 's1', title: 'Valve Service', client: 'Plant 1', version: 1 });
    const op = await queueSyncOp({ type: 'COMPLETE_JOB', jobId: 's1', baseVersion: 1 });
    expect(detectConflict(op, { version: 2 })).not.toBeNull();

    const j = await getJob('s1');
    j.version = 2;
    await putJob(j);

    const progress = [];
    const res1 = await processOutbox({
      forceRetryDue: true,
      onProgress: (p) => progress.push(p),
      transport: async () => ({ ok: true, remoteId: 'r1' })
    });
    expect(res1.conflicts).toBe(1);
    expect(progress).toHaveLength(1);

    await resolveConflictOp(op.opId, 'merge');
    const summary = await getOutboxSummary();
    expect(summary.conflict).toBe(0);
    expect(summary.synced).toBe(1);
  });

  test('isJobOverdue correctly classifies job state', () => {
    expect(isJobOverdue({ status: 'open', dueDate: Date.now() - 86_400_000 })).toBe(true);
    expect(isJobOverdue({ status: 'complete', dueDate: Date.now() - 86_400_000 })).toBe(false);
  });
});
