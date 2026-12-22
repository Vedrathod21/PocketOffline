/**
 * PocketOffline — Offline & Sync Queue Center
 * Pending/Synced/Failed/Conflict queue, retry controls, conflict resolution,
 * storage quota bar, backend integration status, and validated JSON backup/restore.
 */

import {
  getAllOutbox, getStorageEstimate, exportBackup, validateBackupPayload, importBackup, clearSyncedOutbox, deleteOutboxOp
} from '../db.js';
import {
  processOutbox, retryOutboxOp, retryAllFailed, resolveConflictOp, getBackendSyncStatus
} from '../sync.js';
import { appState, openModal, toast } from '../store.js';
import { escapeHtml, formatBytes, formatDateTime, downloadFile } from '../utils.js';

let activeStatus = 'all';

export async function renderSyncCenterView(container, { onDataChanged }) {
  const [ops, quota, backend] = await Promise.all([
    getAllOutbox(),
    getStorageEstimate(),
    getBackendSyncStatus({ force: true })
  ]);
  appState.backendStatus = backend;

  const counts = {
    all: ops.length,
    pending: ops.filter((o) => o.status === 'pending' || o.status === 'syncing').length,
    failed: ops.filter((o) => o.status === 'failed').length,
    conflict: ops.filter((o) => o.status === 'conflict').length,
    synced: ops.filter((o) => o.status === 'synced').length
  };
  const filtered = activeStatus === 'all'
    ? ops
    : ops.filter((o) => activeStatus === 'pending' ? (o.status === 'pending' || o.status === 'syncing') : o.status === activeStatus);

  container.innerHTML = `
    <div class="po-page-head">
      <div>
        <h1 class="po-page-title">Offline & Sync Center</h1>
        <p class="po-page-sub">Idempotent outbox · exponential backoff · conflict resolution & backup</p>
      </div>
      <div class="po-page-actions">
        <button type="button" class="po-btn ghost" id="syncRetryAll" ${counts.failed ? '' : 'disabled'}>Retry Failed</button>
        <button type="button" class="po-btn primary" id="syncRunNow">Process Queue Now</button>
      </div>
    </div>

    <div class="po-panel" id="syncProgressWrap" hidden>
      <div class="po-panel-head" style="margin-bottom:8px">
        <strong id="syncProgressLabel">Synchronizing…</strong>
        <span class="po-meta-inline tabular" id="syncProgressPct">0%</span>
      </div>
      <div class="po-progress-track"><div class="po-progress-fill" id="syncProgressFill" style="width:0%"></div></div>
    </div>

    <div class="po-kpi-grid cols-3">
      <div class="po-kpi-card">
        <span class="po-kpi-label">Network & Adapter</span>
        <span class="po-kpi-value ${appState.isOnline ? 'text-success' : 'text-gold'}" style="font-size:20px">${appState.isOnline ? 'Online' : 'Offline Mode'}</span>
        <span class="po-kpi-meta">${backend.configured ? escapeHtml(backend.provider || 'Remote Server Configured') : 'Local Outbox Adapter (Jobber OAuth not set)'}</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Queue Health</span>
        <span class="po-kpi-value tabular">${counts.pending} pending</span>
        <span class="po-kpi-meta">${counts.failed} failed · ${counts.conflict} conflicts · ${counts.synced} synced</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Device Storage Quota</span>
        <span class="po-kpi-value tabular">${escapeHtml(formatBytes(quota.usage))}</span>
        <div class="po-progress-track"><div class="po-progress-fill" style="width:${quota.percent}%"></div></div>
        <span class="po-kpi-meta tabular">${quota.quota ? `${quota.percent}% of ${escapeHtml(formatBytes(quota.quota))}` : 'Quota unavailable'} · ${quota.persisted ? 'Persistent' : 'Standard'}</span>
      </div>
    </div>

    <section class="po-panel">
      <div class="po-panel-head">
        <h2>Backup & Disaster Recovery</h2>
        <span class="po-meta-inline">Full JSON archive of local IndexedDB stores</span>
      </div>
      <div class="po-btn-row">
        <button type="button" class="po-btn ghost sm" id="btnExportBackup">Export JSON Backup</button>
        <button type="button" class="po-btn ghost sm" id="btnImportBackup">Restore Backup</button>
        <button type="button" class="po-btn ghost sm" id="btnClearSynced" ${counts.synced ? '' : 'disabled'}>Clear Synced History</button>
        <input type="file" id="backupFileInput" accept="application/json,.json" hidden />
      </div>
    </section>

    <section class="po-panel">
      <div class="po-segmented" style="margin-bottom:14px">
        ${[['all', `All (${counts.all})`], ['pending', `Pending (${counts.pending})`], ['failed', `Failed (${counts.failed})`], ['conflict', `Conflicts (${counts.conflict})`], ['synced', `Synced (${counts.synced})`]].map(([k, lbl]) => `
          <button type="button" class="po-seg-btn ${activeStatus === k ? 'active' : ''}" data-sfilter="${k}">${lbl}</button>
        `).join('')}
      </div>

      ${filtered.length === 0 ? `
        <div class="po-chart-empty">No operations in this queue filter.</div>
      ` : `
        <div class="po-table-wrap">
          <table class="po-table">
            <thead>
              <tr>
                <th>Operation</th>
                <th>Job</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>Created</th>
                <th>Details</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map((op) => {
                const stCls = op.status === 'synced' ? 'text-success' : op.status === 'failed' || op.status === 'conflict' ? 'text-danger' : 'text-gold';
                return `
                  <tr>
                    <td class="po-mono">${escapeHtml(op.type)}</td>
                    <td class="tabular">${escapeHtml(op.jobId ? op.jobId.slice(0, 10) : '—')}</td>
                    <td class="capitalize ${stCls}">${escapeHtml(op.status)}</td>
                    <td class="tabular">${op.attempts || 0}/${op.maxAttempts || 5}</td>
                    <td class="tabular">${escapeHtml(formatDateTime(op.createdAt))}</td>
                    <td class="po-table-note">${escapeHtml(op.lastError || (op.remoteId ? `Ref: ${op.remoteId}` : 'Queued'))}</td>
                    <td class="text-right po-actions-cell">
                      ${op.status === 'failed' ? `<button type="button" class="po-link-btn" data-retry-op="${escapeHtml(op.opId)}">Retry</button>` : ''}
                      ${op.status === 'conflict' ? `<button type="button" class="po-link-btn text-danger" data-resolve-op="${escapeHtml(op.opId)}">Resolve</button>` : ''}
                      <button type="button" class="po-link-btn" data-del-op="${escapeHtml(op.opId)}">Remove</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `}
    </section>
  `;

  const reload = async () => {
    await onDataChanged();
    await renderSyncCenterView(container, { onDataChanged });
  };

  container.querySelector('#syncRunNow').addEventListener('click', async () => {
    if (!navigator.onLine) {
      toast('Still offline — queue remains safely stored on device.', { type: 'error' });
      return;
    }
    const wrap = container.querySelector('#syncProgressWrap');
    const lbl = container.querySelector('#syncProgressLabel');
    const pctEl = container.querySelector('#syncProgressPct');
    const fill = container.querySelector('#syncProgressFill');
    if (wrap) wrap.hidden = false;

    const res = await processOutbox({
      forceRetryDue: true,
      onProgress: ({ current, total, op }) => {
        const pct = total > 0 ? Math.round((current / total) * 100) : 0;
        if (lbl) lbl.textContent = `Processing ${op.type} (${current}/${total})…`;
        if (pctEl) pctEl.textContent = `${pct}%`;
        if (fill) fill.style.width = `${pct}%`;
      }
    });
    toast(`Processed ${res.processed} · Failed ${res.failed} · Conflicts ${res.conflicts}`, {
      type: res.failed || res.conflicts ? 'error' : 'success'
    });
    await reload();
  });

  container.querySelector('#syncRetryAll').addEventListener('click', async () => {
    const res = await retryAllFailed();
    toast(`Retried failed items: ${res.processed} synced, ${res.failed} failed`);
    await reload();
  });

  container.querySelector('#btnClearSynced').addEventListener('click', async () => {
    const removed = await clearSyncedOutbox();
    toast(`Cleared ${removed} synced log item(s)`);
    await reload();
  });

  container.querySelector('#btnExportBackup').addEventListener('click', async () => {
    const archive = await exportBackup();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(JSON.stringify(archive, null, 2), `pocketoffline-backup-${stamp}.json`, 'application/json');
    toast('Backup archive exported', { type: 'success' });
  });

  container.querySelector('#btnImportBackup').addEventListener('click', () => {
    container.querySelector('#backupFileInput').click();
  });

  container.querySelector('#backupFileInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      const check = validateBackupPayload(parsed);
      if (!check.ok) {
        toast(check.error, { type: 'error' });
        return;
      }
      const d = parsed.data || {};
      const countsHtml = [
        ['Jobs', (d.jobs || []).length],
        ['Customers', (d.customers || []).length],
        ['Technicians', (d.technicians || []).length],
        ['Invoices/Estimates', (d.invoices || []).length],
        ['Media Attachments', (d.photos || []).length],
        ['Outbox Ops', (d.outbox || []).length]
      ].map(([label, n]) => `<div><dt>${label}</dt><dd class="tabular">${n}</dd></div>`).join('');

      openModal({
        title: 'Restore Backup Archive',
        size: 'sm',
        bodyHtml: `
          <p class="po-modal-copy" style="margin-bottom:12px">Validated archive exported ${escapeHtml(parsed.exportedAt || 'unknown date')} (schema v${escapeHtml(parsed.schemaVersion || '?')}).</p>
          <dl class="po-dl">${countsHtml}</dl>
        `,
        footerHtml: `
          <button type="button" class="po-btn ghost sm" data-modal-close="cancel">Cancel</button>
          <button type="button" class="po-btn danger sm" id="bkReplace">Replace All</button>
          <button type="button" class="po-btn primary sm" id="bkMerge">Merge Backup</button>
        `,
        onMount: (modal, close) => {
          const run = async (mode) => {
            const counts = await importBackup(parsed, { mode });
            const total = Object.values(counts).reduce((a, b) => a + b, 0);
            close();
            toast(`Restored ${total} records (${mode})`, { type: 'success' });
            await reload();
          };
          modal.querySelector('#bkMerge').addEventListener('click', () => run('merge'));
          modal.querySelector('#bkReplace').addEventListener('click', () => run('replace'));
        }
      });
    } catch (err) {
      toast(`Restore failed: ${err.message}`, { type: 'error' });
    } finally {
      e.target.value = '';
    }
  });

  container.querySelectorAll('[data-sfilter]').forEach((b) => {
    b.addEventListener('click', () => {
      activeStatus = b.dataset.sfilter;
      renderSyncCenterView(container, { onDataChanged });
    });
  });

  container.querySelectorAll('[data-retry-op]').forEach((b) => {
    b.addEventListener('click', async () => {
      await retryOutboxOp(b.dataset.retryOp);
      toast('Retry attempted');
      await reload();
    });
  });

  container.querySelectorAll('[data-resolve-op]').forEach((b) => {
    b.addEventListener('click', () => {
      const op = ops.find((x) => x.opId === b.dataset.resolveOp);
      if (!op) return;
      openModal({
        title: 'Resolve Sync Conflict',
        size: 'sm',
        bodyHtml: `
          <p class="po-modal-copy">${escapeHtml(op.lastError || 'Version mismatch detected on queued operation.')}</p>
          <p class="po-list-meta" style="margin-top:10px">Choose how to proceed with operation <strong>${escapeHtml(op.type)}</strong>:</p>
        `,
        footerHtml: `
          <button type="button" class="po-btn danger sm" id="resDiscard">Discard Op</button>
          <button type="button" class="po-btn ghost sm" id="resMerge">Merge Latest</button>
          <button type="button" class="po-btn primary sm" id="resKeep">Keep & Re-queue</button>
        `,
        onMount: (modal, close) => {
          modal.querySelector('#resDiscard').addEventListener('click', async () => {
            await resolveConflictOp(op.opId, 'discard');
            close(); toast('Conflict discarded'); await reload();
          });
          modal.querySelector('#resMerge').addEventListener('click', async () => {
            await resolveConflictOp(op.opId, 'merge');
            close(); toast('Merged and re-queued', { type: 'success' }); await reload();
          });
          modal.querySelector('#resKeep').addEventListener('click', async () => {
            await resolveConflictOp(op.opId, 'keep_local');
            close(); toast('Re-queued with latest version', { type: 'success' }); await reload();
          });
        }
      });
    });
  });

  container.querySelectorAll('[data-del-op]').forEach((b) => {
    b.addEventListener('click', async () => {
      await deleteOutboxOp(b.dataset.delOp);
      toast('Queue item removed');
      await reload();
    });
  });
}
