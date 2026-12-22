/**
 * PocketOffline — Sync Engine (outbox → mock Jobber / real GraphQL later)
 * Idempotent, offline-first, Cloud Dynasty
 */

import { getPendingOutbox, markOutboxSynced, clearSyncedOutbox, getJob, putJob } from './db.js';

const MOCK_ENDPOINT = '/api/mock-jobber-sync'; // will be intercepted or mocked

/**
 * Simulate Jobber GraphQL mutation response.
 * In production replace with real OAuth + GraphQL calls to api.getjobber.com
 */
async function sendToJobber(op) {
  // Simulate network latency & occasional failure for demo realism
  await new Promise(r => setTimeout(r, 400 + Math.random() * 600));

  if (!navigator.onLine) {
    throw new Error('Still offline');
  }

  // Mock success with idempotency
  return {
    ok: true,
    remoteId: `jobber_${op.jobId || op.opId}`,
    opId: op.opId,
    receivedAt: new Date().toISOString(),
    type: op.type
  };
}

export async function processOutbox({ onProgress } = {}) {
  const pending = await getPendingOutbox();
  if (!pending.length) {
    return { processed: 0, failed: 0 };
  }

  let processed = 0;
  let failed = 0;

  for (const op of pending) {
    try {
      if (onProgress) onProgress({ current: processed + failed + 1, total: pending.length, op });
      const result = await sendToJobber(op);
      await markOutboxSynced(op.opId);

      // Update local job status if this was a completion
      if (op.type === 'COMPLETE_JOB' && op.jobId) {
        const job = await getJob(op.jobId);
        if (job) {
          job.syncStatus = 'synced';
          job.remoteId = result.remoteId;
          job.updatedAt = Date.now();
          await putJob(job);
        }
      }
      processed++;
    } catch (err) {
      console.warn('[sync] failed op', op.opId, err.message);
      failed++;
    }
  }

  await clearSyncedOutbox();
  return { processed, failed };
}

export function watchOnline(callback) {
  const handler = () => callback(navigator.onLine);
  window.addEventListener('online', handler);
  window.addEventListener('offline', handler);
  // initial
  callback(navigator.onLine);
  return () => {
    window.removeEventListener('online', handler);
    window.removeEventListener('offline', handler);
  };
}
