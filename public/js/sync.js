/**
 * PocketOffline — Resilient Sync Engine
 * Idempotent outbox · exponential backoff · conflict detection · pluggable adapter
 * Cloud Dynasty
 */

import {
  addOutbox,
  getAllOutbox,
  getOutboxOp,
  getPendingOutbox,
  getOutboxByStatus,
  updateOutboxOp,
  markOutboxSynced,
  clearSyncedOutbox,
  deleteOutboxOp,
  getJob,
  putJob,
  logActivity,
  addNotification
} from './db.js';
import { uuid } from './utils.js';

let syncInProgress = false;
let backendStatusCache = null;

/**
 * Compute exponential backoff delay (capped at 5 minutes).
 */
export function computeBackoffMs(attempts, baseMs = 2000, maxMs = 300_000) {
  const safeAttempts = Math.max(1, Number(attempts) || 1);
  return Math.min(maxMs, baseMs * Math.pow(2, safeAttempts - 1));
}

export async function getBackendSyncStatus({ force = false } = {}) {
  if (backendStatusCache && !force) return backendStatusCache;
  if (typeof fetch !== 'function') {
    backendStatusCache = { configured: false, mode: 'local-outbox', provider: 'Local Outbox Adapter' };
    return backendStatusCache;
  }
  try {
    const resp = await fetch('/api/sync/status', { cache: 'no-store' });
    if (resp.ok) {
      backendStatusCache = await resp.json();
      return backendStatusCache;
    }
  } catch {
    // Offline or unreachable — gracefully report local mode
  }
  backendStatusCache = {
    configured: false,
    mode: 'local-outbox',
    provider: 'Local Outbox (Offline)'
  };
  return backendStatusCache;
}

/**
 * Queue an idempotent operation and attempt Background Sync registration.
 */
export async function queueSyncOp({ type, jobId = null, photoId = null, baseVersion = null, payload = {} }) {
  const op = await addOutbox({
    opId: uuid(),
    type,
    jobId,
    photoId,
    baseVersion,
    status: 'pending',
    attempts: 0,
    maxAttempts: 5,
    nextRetryAt: null,
    lastError: null,
    createdAt: Date.now(),
    payload
  });
  registerBackgroundSync().catch(() => {});
  return op;
}

export async function registerBackgroundSync() {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'SyncManager' in window) {
    const reg = await navigator.serviceWorker.ready;
    if (reg.sync && typeof reg.sync.register === 'function') {
      await reg.sync.register('pocketoffline-outbox');
      return true;
    }
  }
  return false;
}

/**
 * Detect whether a local record version has diverged from the operation's baseVersion.
 */
export function detectConflict(op, currentRecord) {
  if (!op || !currentRecord) return null;
  if (typeof op.baseVersion !== 'number' || typeof currentRecord.version !== 'number') return null;
  if (currentRecord.version > op.baseVersion) {
    return {
      opId: op.opId,
      baseVersion: op.baseVersion,
      currentVersion: currentRecord.version,
      reason: `Local record was modified (v${currentRecord.version}) after this operation was queued (v${op.baseVersion}).`
    };
  }
  return null;
}

/**
 * Send one operation through either the configured server endpoint or the
 * honest local outbox simulation adapter (clearly tagged as non-production).
 */
async function defaultTransport(op, status) {
  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
  if (!isOnline) {
    throw new Error('Device is offline');
  }

  if (status && status.configured && typeof fetch === 'function') {
    const resp = await fetch('/api/sync/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': op.opId
      },
      body: JSON.stringify(op)
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`Sync endpoint returned ${resp.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
    }
    return resp.json();
  }

  // Honest Local Outbox Adapter — no external Jobber credentials are configured
  await new Promise((r) => setTimeout(r, 120));
  return {
    ok: true,
    mode: 'local-outbox',
    remoteId: `local_sync_${op.jobId || op.opId.slice(0, 8)}`,
    opId: op.opId,
    receivedAt: new Date().toISOString(),
    type: op.type
  };
}

export async function processOutbox({
  onProgress,
  forceRetryDue = false,
  transport = null
} = {}) {
  if (syncInProgress) {
    return { processed: 0, failed: 0, conflicts: 0, skipped: 0, busy: true };
  }
  syncInProgress = true;
  let processed = 0;
  let failed = 0;
  let conflicts = 0;
  let skipped = 0;

  try {
    const pending = await getPendingOutbox();
    if (!pending.length) {
      return { processed: 0, failed: 0, conflicts: 0, skipped: 0 };
    }

    const backendStatus = transport ? { configured: true, mode: 'custom' } : await getBackendSyncStatus();
    const send = transport || ((op) => defaultTransport(op, backendStatus));
    const now = Date.now();

    for (let i = 0; i < pending.length; i++) {
      const op = pending[i];

      // Respect exponential backoff unless user manually forces sync
      if (!forceRetryDue && op.nextRetryAt && op.nextRetryAt > now) {
        skipped++;
        continue;
      }

      try {
        if (onProgress) {
          onProgress({ current: i + 1, total: pending.length, op });
        }

        // Conflict check against current local job version (for update/complete ops)
        if (op.jobId && op.type !== 'ADD_PHOTO' && op.type !== 'ADD_DOCUMENT' && op.baseVersion != null) {
          const job = await getJob(op.jobId);
          const conflict = detectConflict(op, job);
          if (conflict && !op.conflictResolved) {
            await updateOutboxOp(op.opId, {
              status: 'conflict',
              lastError: conflict.reason,
              conflictMeta: conflict
            });
            if (job) {
              job.syncStatus = 'conflict';
              await putJob(job);
            }
            conflicts++;
            continue;
          }
        }

        await updateOutboxOp(op.opId, { status: 'syncing' });
        const result = await send(op);

        await markOutboxSynced(op.opId, {
          remoteId: result.remoteId || null,
          syncMode: result.mode || backendStatus.mode
        });

        if (op.jobId && (op.type === 'COMPLETE_JOB' || op.type === 'UPDATE_JOB' || op.type === 'ADD_SIGNATURE')) {
          const job = await getJob(op.jobId);
          if (job) {
            if (op.type === 'COMPLETE_JOB' || job.syncStatus !== 'conflict') {
              job.syncStatus = 'synced';
            }
            if (result.remoteId) job.remoteId = result.remoteId;
            job.lastSyncedAt = Date.now();
            await putJob(job);
          }
        }

        processed++;
      } catch (err) {
        const attempts = (Number(op.attempts) || 0) + 1;
        const maxAttempts = Number(op.maxAttempts) || 5;
        const terminal = attempts >= maxAttempts;
        const nextRetryAt = terminal ? null : Date.now() + computeBackoffMs(attempts);
        await updateOutboxOp(op.opId, {
          status: terminal ? 'failed' : 'pending',
          attempts,
          lastError: err?.message || 'Unknown sync error',
          nextRetryAt
        });
        if (op.jobId) {
          const job = await getJob(op.jobId);
          if (job && job.syncStatus !== 'synced') {
            job.syncStatus = terminal ? 'failed' : 'pending';
            await putJob(job);
          }
        }
        failed++;
      }
    }

    if (processed > 0) {
      await logActivity({
        type: 'sync',
        entityType: 'outbox',
        message: backendStatus.configured
          ? `Synced ${processed} queued item(s) to ${backendStatus.provider || 'remote server'}`
          : `Processed ${processed} queued item(s) via Local Outbox Adapter`
      });
    }
    if (failed > 0 || conflicts > 0) {
      await addNotification({
        title: conflicts > 0 ? 'Sync conflicts need review' : 'Sync retry scheduled',
        body: `${failed} failed, ${conflicts} conflict(s). Open Sync Queue to inspect.`,
        level: 'warning',
        entityType: 'outbox'
      });
    }

    return { processed, failed, conflicts, skipped, mode: backendStatus.mode };
  } finally {
    syncInProgress = false;
  }
}

export async function retryOutboxOp(opId) {
  const op = await getOutboxOp(opId);
  if (!op) return null;
  await updateOutboxOp(opId, {
    status: 'pending',
    nextRetryAt: null,
    lastError: null
  });
  return processOutbox({ forceRetryDue: true });
}

export async function retryAllFailed() {
  const failed = await getOutboxByStatus('failed');
  for (const op of failed) {
    await updateOutboxOp(op.opId, {
      status: 'pending',
      attempts: 0,
      nextRetryAt: null,
      lastError: null
    });
  }
  return processOutbox({ forceRetryDue: true });
}

export async function resolveConflictOp(opId, strategy = 'keep_local') {
  const op = await getOutboxOp(opId);
  if (!op) return null;

  if (strategy === 'discard') {
    await deleteOutboxOp(opId);
    if (op.jobId) {
      const job = await getJob(op.jobId);
      if (job && job.syncStatus === 'conflict') {
        job.syncStatus = 'local';
        await putJob(job);
      }
    }
    await logActivity({ type: 'sync', entityType: 'outbox', entityId: op.jobId, message: `Discarded conflicting sync op (${op.type})` });
    return { resolved: true, strategy };
  }

  // keep_local or merge: rebase onto latest job version and re-queue
  const job = op.jobId ? await getJob(op.jobId) : null;
  const mergedPayload = strategy === 'merge' && job
    ? { ...(op.payload || {}), checklist: job.checklist, form: job.form, mergedAt: new Date().toISOString() }
    : op.payload;

  await updateOutboxOp(opId, {
    status: 'pending',
    baseVersion: job ? job.version : op.baseVersion,
    payload: mergedPayload,
    conflictResolved: true,
    conflictMeta: null,
    lastError: null,
    nextRetryAt: null
  });

  if (job) {
    job.syncStatus = 'pending';
    await putJob(job);
  }
  await logActivity({ type: 'sync', entityType: 'outbox', entityId: op.jobId, message: `Resolved sync conflict (${strategy})` });
  return processOutbox({ forceRetryDue: true });
}

export async function getOutboxSummary() {
  const all = await getAllOutbox();
  const counts = { total: all.length, pending: 0, syncing: 0, synced: 0, failed: 0, conflict: 0 };
  for (const op of all) {
    if (op.status in counts) counts[op.status]++;
  }
  return counts;
}

export { clearSyncedOutbox, deleteOutboxOp };

export function watchOnline(callback) {
  const handler = () => callback(navigator.onLine);
  window.addEventListener('online', handler);
  window.addEventListener('offline', handler);
  callback(navigator.onLine);
  return () => {
    window.removeEventListener('online', handler);
    window.removeEventListener('offline', handler);
  };
}
