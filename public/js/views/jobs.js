/**
 * PocketOffline — Jobs List & Job Detail Workspace
 * Preserves checklists, forms, photos, signatures & completion queue
 * Adds search/filter, priority, scheduling, recurring, duplicate, archive,
 * notes log, history, compressed multi-photo & document attachments,
 * dual signatures (customer + technician), GPS check-in/out & printable reports.
 */

import {
  getAllJobs, getJob, putJob, deleteJob, duplicateJob, spawnNextRecurringJob,
  getAllCustomers, getAllTechnicians,
  putPhoto, getPhotosForJob, deletePhoto,
  getAllOutbox,
  putLocationEntry, getLocationsForJob,
  getAllInvoices, logActivity
} from '../db.js';
import { queueSyncOp, processOutbox, retryOutboxOp } from '../sync.js';
import {
  appState, can, navigate, toast, openModal, confirmDialog,
  openPrintableReport, renderSafeSignaturePreview, notifyUser
} from '../store.js';
import {
  uuid, escapeHtml, safeImageDataUrl, safeAttachmentDataUrl, safeHttpUrl, safeFilename,
  formatCurrency, formatDate, formatDateTime, formatBytes, formatRelative,
  isJobOverdue, toDateInputValue, fromDateInputValue, debounce,
  validateAttachmentFile, compressImageFile, readFileAsDataUrl,
  haversineKm, buildGoogleMapsUrl, buildMultiStopRouteUrl, calculateInvoiceTotals
} from '../utils.js';

const jobFilters = {
  search: '',
  status: 'all',
  priority: 'all',
  assignee: 'all',
  showArchived: false
};

export async function openJobEditorModal(existingJob = null, { onSaved, prefillCustomer = null } = {}) {
  const [customers, technicians] = await Promise.all([getAllCustomers(), getAllTechnicians()]);
  const isEdit = Boolean(existingJob);
  const j = existingJob || {
    title: '',
    client: prefillCustomer?.name || '',
    customerId: prefillCustomer?.id || '',
    address: prefillCustomer?.addresses?.[0]?.address || '',
    lat: prefillCustomer?.addresses?.[0]?.lat ?? '',
    lng: prefillCustomer?.addresses?.[0]?.lng ?? '',
    assignedTo: appState.settings.activeTechId || technicians[0]?.id || '',
    priority: 'normal',
    status: 'open',
    recurrence: 'none',
    scheduledFor: Date.now(),
    dueDate: Date.now() + 86_400_000,
    estimatedValue: ''
  };

  openModal({
    title: isEdit ? 'Edit Work Order' : 'New Offline Work Order',
    size: 'lg',
    bodyHtml: `
      <form id="jobEditorForm" class="po-form-grid">
        <div class="po-field full">
          <label for="je-title">Work order title *</label>
          <input id="je-title" required value="${escapeHtml(j.title)}" placeholder="e.g. HVAC Filter Replacement" />
        </div>
        <div class="po-field">
          <label for="je-customer">Customer profile</label>
          <select id="je-customer">
            <option value="">Custom / walk-in</option>
            ${customers.map((c) => `<option value="${escapeHtml(c.id)}" ${j.customerId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="po-field">
          <label for="je-client">Client display name *</label>
          <input id="je-client" required value="${escapeHtml(j.client || '')}" placeholder="Client or site name" />
        </div>
        <div class="po-field full">
          <label for="je-address">Service address</label>
          <input id="je-address" value="${escapeHtml(j.address || '')}" placeholder="Street, building, room, or GPS note" />
        </div>
        <div class="po-field">
          <label for="je-lat">Latitude (optional)</label>
          <input id="je-lat" type="number" step="any" value="${escapeHtml(j.lat ?? '')}" placeholder="37.7897" />
        </div>
        <div class="po-field">
          <label for="je-lng">Longitude (optional)</label>
          <input id="je-lng" type="number" step="any" value="${escapeHtml(j.lng ?? '')}" placeholder="-122.4014" />
        </div>
        <div class="po-field">
          <label for="je-assignee">Assigned technician</label>
          <select id="je-assignee">
            <option value="">Unassigned</option>
            ${technicians.map((t) => `<option value="${escapeHtml(t.id)}" ${j.assignedTo === t.id ? 'selected' : ''}>${escapeHtml(t.name)} (${escapeHtml(t.role)})</option>`).join('')}
          </select>
        </div>
        <div class="po-field">
          <label for="je-priority">Priority</label>
          <select id="je-priority">
            ${['low', 'normal', 'high', 'urgent'].map((p) => `<option value="${p}" ${j.priority === p ? 'selected' : ''}>${p[0].toUpperCase() + p.slice(1)}</option>`).join('')}
          </select>
        </div>
        <div class="po-field">
          <label for="je-status">Status</label>
          <select id="je-status">
            <option value="open" ${j.status === 'open' ? 'selected' : ''}>Open</option>
            <option value="in_progress" ${j.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
            <option value="complete" ${j.status === 'complete' ? 'selected' : ''}>Complete</option>
            <option value="cancelled" ${j.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
          </select>
        </div>
        <div class="po-field">
          <label for="je-recurrence">Recurrence</label>
          <select id="je-recurrence">
            ${['none', 'weekly', 'monthly', 'quarterly', 'yearly'].map((r) => `<option value="${r}" ${j.recurrence === r ? 'selected' : ''}>${r[0].toUpperCase() + r.slice(1)}</option>`).join('')}
          </select>
        </div>
        <div class="po-field">
          <label for="je-scheduled">Scheduled date</label>
          <input id="je-scheduled" type="date" value="${toDateInputValue(j.scheduledFor)}" />
        </div>
        <div class="po-field">
          <label for="je-due">Due date</label>
          <input id="je-due" type="date" value="${toDateInputValue(j.dueDate)}" />
        </div>
        <div class="po-field">
          <label for="je-value">Estimated value (${escapeHtml(appState.settings.currency)})</label>
          <input id="je-value" type="number" step="0.01" min="0" value="${escapeHtml(j.estimatedValue ?? '')}" placeholder="0.00" />
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="po-btn ghost" data-modal-close="cancel">Cancel</button>
      <button type="submit" form="jobEditorForm" class="po-btn primary">${isEdit ? 'Save Changes' : 'Create Work Order'}</button>
    `,
    onMount: (modal, close) => {
      const custSel = modal.querySelector('#je-customer');
      custSel.addEventListener('change', () => {
        const cust = customers.find((c) => c.id === custSel.value);
        if (cust) {
          modal.querySelector('#je-client').value = cust.name;
          if (!modal.querySelector('#je-address').value && cust.addresses?.[0]) {
            modal.querySelector('#je-address').value = cust.addresses[0].address;
            if (cust.addresses[0].lat != null) modal.querySelector('#je-lat').value = cust.addresses[0].lat;
            if (cust.addresses[0].lng != null) modal.querySelector('#je-lng').value = cust.addresses[0].lng;
          }
        }
      });

      modal.querySelector('#jobEditorForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const now = Date.now();
        const title = modal.querySelector('#je-title').value.trim();
        const client = modal.querySelector('#je-client').value.trim();
        if (!title || !client) {
          toast('Title and client name are required.', { type: 'error' });
          return;
        }
        const latRaw = modal.querySelector('#je-lat').value;
        const lngRaw = modal.querySelector('#je-lng').value;
        const nextJob = {
          ...(existingJob || {
            id: uuid(),
            syncStatus: 'local',
            checklist: [
              { id: uuid(), text: 'Arrive on site & safety check', done: false },
              { id: uuid(), text: 'Perform primary service task', done: false },
              { id: uuid(), text: 'Clean up & document outcome', done: false }
            ],
            form: { notes: '', hours: '', parts: '', serial: '' },
            notesLog: [],
            signature: null,
            customerSignature: null,
            techSignature: null,
            history: [],
            version: 0,
            archived: false,
            createdAt: now
          }),
          title,
          customerId: custSel.value || null,
          client,
          address: modal.querySelector('#je-address').value.trim(),
          lat: latRaw !== '' ? Number(latRaw) : null,
          lng: lngRaw !== '' ? Number(lngRaw) : null,
          assignedTo: modal.querySelector('#je-assignee').value || null,
          priority: modal.querySelector('#je-priority').value,
          status: modal.querySelector('#je-status').value,
          recurrence: modal.querySelector('#je-recurrence').value,
          scheduledFor: fromDateInputValue(modal.querySelector('#je-scheduled').value),
          dueDate: fromDateInputValue(modal.querySelector('#je-due').value),
          estimatedValue: Number(modal.querySelector('#je-value').value) || 0,
          version: (existingJob?.version || 0) + 1,
          updatedAt: now
        };
        nextJob.history = [
          { id: uuid(), action: isEdit ? 'Work order updated' : 'Work order created offline', at: now },
          ...(nextJob.history || [])
        ].slice(0, 50);

        await putJob(nextJob);
        await logActivity({
          type: 'job',
          entityType: 'job',
          entityId: nextJob.id,
          message: `${isEdit ? 'Updated' : 'Created'} work order "${nextJob.title}"`
        });

        const prevAssignee = existingJob?.assignedTo || null;
        if (nextJob.assignedTo && nextJob.assignedTo !== prevAssignee) {
          const assignedTech = technicians.find((t) => t.id === nextJob.assignedTo);
          await notifyUser({
            title: isEdit ? 'Work order reassigned' : 'Work order assigned',
            body: `"${nextJob.title}" assigned to ${assignedTech?.name || 'technician'}.`,
            level: 'info',
            entityType: 'job',
            entityId: nextJob.id
          });
        }

        if (isEdit) {
          await queueSyncOp({
            type: 'UPDATE_JOB',
            jobId: nextJob.id,
            baseVersion: nextJob.version,
            payload: { title: nextJob.title, status: nextJob.status, priority: nextJob.priority }
          });
        }

        close();
        toast(isEdit ? 'Work order updated' : 'Work order created offline', { type: 'success' });
        if (onSaved) await onSaved(nextJob);
      });
    }
  });
}

export async function renderJobsView(container, { onDataChanged }) {
  const [jobs, technicians] = await Promise.all([getAllJobs(), getAllTechnicians()]);
  const techMap = Object.fromEntries(technicians.map((t) => [t.id, t]));

  const filtered = jobs.filter((j) => {
    if (!jobFilters.showArchived && j.archived) return false;
    if (jobFilters.showArchived && !j.archived) return false;
    if (jobFilters.status === 'overdue' && !isJobOverdue(j)) return false;
    if (jobFilters.status !== 'all' && jobFilters.status !== 'overdue' && j.status !== jobFilters.status) return false;
    if (jobFilters.priority !== 'all' && j.priority !== jobFilters.priority) return false;
    if (jobFilters.assignee !== 'all' && (j.assignedTo || '') !== jobFilters.assignee) return false;
    if (jobFilters.search.trim()) {
      const q = jobFilters.search.trim().toLowerCase();
      const hay = `${j.title} ${j.client} ${j.address} ${j.id}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const routeUrl = safeHttpUrl(buildMultiStopRouteUrl(filtered));

  container.innerHTML = `
    <div class="po-page-head">
      <div>
        <h1 class="po-page-title">Work Orders</h1>
        <p class="po-page-sub tabular">${filtered.length} shown · ${jobs.filter((j) => !j.archived).length} active · ${jobs.filter((j) => j.archived).length} archived</p>
      </div>
      <div class="po-page-actions">
        ${routeUrl ? `<a class="po-btn ghost" href="${routeUrl}" target="_blank" rel="noopener noreferrer">Plan Route</a>` : ''}
        <button type="button" class="po-btn primary" id="jobsNewBtn">New Work Order</button>
      </div>
    </div>

    <div class="po-toolbar">
      <input type="search" id="jobsSearch" class="po-input" placeholder="Search title, client, address…" value="${escapeHtml(jobFilters.search)}" aria-label="Search work orders" />
      <select id="jobsStatus" class="po-select" aria-label="Filter by status">
        <option value="all" ${jobFilters.status === 'all' ? 'selected' : ''}>All statuses</option>
        <option value="open" ${jobFilters.status === 'open' ? 'selected' : ''}>Open</option>
        <option value="in_progress" ${jobFilters.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
        <option value="overdue" ${jobFilters.status === 'overdue' ? 'selected' : ''}>Overdue</option>
        <option value="complete" ${jobFilters.status === 'complete' ? 'selected' : ''}>Complete</option>
        <option value="cancelled" ${jobFilters.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
      </select>
      <select id="jobsPriority" class="po-select" aria-label="Filter by priority">
        <option value="all" ${jobFilters.priority === 'all' ? 'selected' : ''}>All priorities</option>
        <option value="urgent" ${jobFilters.priority === 'urgent' ? 'selected' : ''}>Urgent</option>
        <option value="high" ${jobFilters.priority === 'high' ? 'selected' : ''}>High</option>
        <option value="normal" ${jobFilters.priority === 'normal' ? 'selected' : ''}>Normal</option>
        <option value="low" ${jobFilters.priority === 'low' ? 'selected' : ''}>Low</option>
      </select>
      <select id="jobsAssignee" class="po-select" aria-label="Filter by technician">
        <option value="all" ${jobFilters.assignee === 'all' ? 'selected' : ''}>All technicians</option>
        ${technicians.map((t) => `<option value="${escapeHtml(t.id)}" ${jobFilters.assignee === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}
      </select>
      <button type="button" class="po-btn ghost sm ${jobFilters.showArchived ? 'active' : ''}" id="jobsArchiveToggle">
        ${jobFilters.showArchived ? 'Showing Archived' : 'Show Archived'}
      </button>
    </div>

    ${filtered.length === 0 ? `
      <div class="po-empty-panel">
        <h2>No matching work orders</h2>
        <p>${jobFilters.showArchived ? 'Archived work orders will appear here.' : 'Try adjusting your search filters or create a new offline work order.'}</p>
        ${!jobFilters.showArchived ? '<button type="button" class="po-btn primary" id="jobsEmptyNew">Create Work Order</button>' : ''}
      </div>
    ` : `
      <div class="po-card-grid">
        ${filtered.map((j) => {
          const overdue = isJobOverdue(j);
          const done = (j.checklist || []).filter((c) => c.done).length;
          const total = (j.checklist || []).length;
          const tech = j.assignedTo ? techMap[j.assignedTo] : null;
          const syncLabel = j.syncStatus === 'synced' ? 'Synced'
            : j.syncStatus === 'failed' ? 'Sync failed'
            : j.syncStatus === 'conflict' ? 'Conflict'
            : j.syncStatus === 'pending' ? 'Pending sync'
            : 'Saved locally';
          const statusClass = overdue ? 'text-danger' : j.status === 'complete' ? 'text-success' : j.status === 'in_progress' ? 'text-info' : 'text-gold';
          return `
            <article class="po-job-card" data-job-card="${escapeHtml(j.id)}">
              <div class="po-job-card-top">
                <span class="po-meta-inline ${statusClass}">${overdue ? 'Overdue' : escapeHtml((j.status || 'open').replace('_', ' '))}</span>
                <span class="po-meta-inline capitalize">${escapeHtml(j.priority || 'normal')} priority</span>
              </div>
              <h3 class="po-job-card-title">${escapeHtml(j.title)}</h3>
              <p class="po-job-card-client">${escapeHtml(j.client || 'No client')}${j.address ? ` · ${escapeHtml(j.address)}` : ''}</p>
              <div class="po-job-card-meta tabular">
                <span>Checklist ${done}/${total}</span>
                <span aria-hidden="true">·</span>
                <span>${tech ? escapeHtml(tech.name) : 'Unassigned'}</span>
                <span aria-hidden="true">·</span>
                <span class="${j.syncStatus === 'failed' || j.syncStatus === 'conflict' ? 'text-danger' : j.syncStatus === 'synced' ? 'text-success' : ''}">${syncLabel}</span>
              </div>
              <div class="po-job-card-foot">
                <span class="po-meta-inline tabular">Due ${escapeHtml(formatDate(j.dueDate))}</span>
                <button type="button" class="po-link-btn" data-open-job="${escapeHtml(j.id)}">Open →</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `}
  `;

  const rerender = () => renderJobsView(container, { onDataChanged });

  container.querySelector('#jobsNewBtn')?.addEventListener('click', () => {
    openJobEditorModal(null, {
      onSaved: async (created) => {
        await onDataChanged();
        navigate('job-detail', { jobId: created.id });
      }
    });
  });
  container.querySelector('#jobsEmptyNew')?.addEventListener('click', () => {
    openJobEditorModal(null, {
      onSaved: async (created) => {
        await onDataChanged();
        navigate('job-detail', { jobId: created.id });
      }
    });
  });

  const searchInput = container.querySelector('#jobsSearch');
  searchInput?.addEventListener('input', debounce(() => {
    jobFilters.search = searchInput.value;
    rerender();
  }, 180));
  container.querySelector('#jobsStatus')?.addEventListener('change', (e) => {
    jobFilters.status = e.target.value;
    rerender();
  });
  container.querySelector('#jobsPriority')?.addEventListener('change', (e) => {
    jobFilters.priority = e.target.value;
    rerender();
  });
  container.querySelector('#jobsAssignee')?.addEventListener('change', (e) => {
    jobFilters.assignee = e.target.value;
    rerender();
  });
  container.querySelector('#jobsArchiveToggle')?.addEventListener('click', () => {
    jobFilters.showArchived = !jobFilters.showArchived;
    rerender();
  });
  container.querySelectorAll('[data-open-job], [data-job-card]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('button') && el.hasAttribute('data-job-card')) return;
      const id = el.dataset.openJob || el.dataset.jobCard;
      navigate('job-detail', { jobId: id });
    });
  });
}

// ============================================================
// JOB DETAIL WORKSPACE
// ============================================================
export async function renderJobDetailView(container, jobId, { onDataChanged }) {
  const [job, photos, technicians, locations, invoices, outboxAll] = await Promise.all([
    getJob(jobId),
    getPhotosForJob(jobId),
    getAllTechnicians(),
    getLocationsForJob(jobId),
    getAllInvoices(),
    getAllOutbox()
  ]);
  const photoOutboxMap = {};
  for (const op of outboxAll) {
    if (op.photoId) photoOutboxMap[op.photoId] = op;
  }

  if (!job) {
    container.innerHTML = `
      <div class="po-empty-panel">
        <h2>Work order not found</h2>
        <p>This record may have been removed or restored from another backup.</p>
        <button type="button" class="po-btn primary" id="backToJobs">Back to Work Orders</button>
      </div>
    `;
    container.querySelector('#backToJobs')?.addEventListener('click', () => navigate('jobs'));
    return;
  }

  const tech = technicians.find((t) => t.id === job.assignedTo);
  const linkedInvoices = invoices.filter((inv) => inv.jobId === job.id);
  const overdue = isJobOverdue(job);
  const tab = appState.jobTab || 'overview';
  const mapUrl = safeHttpUrl(buildGoogleMapsUrl({ address: job.address, lat: job.lat, lng: job.lng }));

  container.innerHTML = `
    <div class="po-detail-top">
      <button type="button" class="po-link-btn" id="jdBack">← Back to Work Orders</button>
      <div class="po-detail-actions">
        <button type="button" class="po-btn ghost sm" id="jdPrint">Print Report</button>
        <button type="button" class="po-btn ghost sm" id="jdEdit">Edit</button>
        <button type="button" class="po-btn ghost sm" id="jdDuplicate">Duplicate</button>
        ${can('archiveJobs') ? `<button type="button" class="po-btn ghost sm" id="jdArchive">${job.archived ? 'Restore' : 'Archive'}</button>` : ''}
        ${can('deleteJobs') ? '<button type="button" class="po-btn danger sm" id="jdDelete">Delete</button>' : ''}
      </div>
    </div>

    <div class="po-detail-header">
      <div>
        <p class="po-meta-inline ${overdue ? 'text-danger' : 'text-gold'}">
          ${overdue ? 'Overdue' : escapeHtml((job.status || 'open').replace('_', ' '))}
          · ${escapeHtml((job.priority || 'normal'))} priority
          · ${escapeHtml(job.syncStatus || 'local')}
          ${job.recurrence && job.recurrence !== 'none' ? `· Repeats ${escapeHtml(job.recurrence)}` : ''}
        </p>
        <h1 class="po-page-title">${escapeHtml(job.title)}</h1>
        <p class="po-page-sub">${escapeHtml(job.client || '')}${job.address ? ` · ${escapeHtml(job.address)}` : ''}</p>
      </div>
      <button type="button" class="po-btn primary" id="jdCompleteBtn">
        ${job.status === 'complete' ? 'Re-queue Sync' : 'Mark Complete & Queue Sync'}
      </button>
    </div>

    <nav class="po-tabs" role="tablist" aria-label="Work order sections">
      ${[
        ['overview', 'Overview'],
        ['checklist', `Checklist (${(job.checklist || []).filter((c) => c.done).length}/${(job.checklist || []).length})`],
        ['form', 'Form'],
        ['photos', `Media (${photos.length})`],
        ['signature', 'Signatures'],
        ['location', 'GPS & Billing']
      ].map(([id, label]) => `
        <button type="button" role="tab" aria-selected="${tab === id}" class="po-tab ${tab === id ? 'active' : ''}" data-jtab="${id}">${escapeHtml(label)}</button>
      `).join('')}
    </nav>

    <div id="jdTabBody" class="po-tab-body"></div>
  `;

  const reload = async () => {
    await onDataChanged();
    await renderJobDetailView(container, jobId, { onDataChanged });
  };

  container.querySelector('#jdBack').addEventListener('click', () => navigate('jobs'));
  container.querySelector('#jdEdit').addEventListener('click', () => openJobEditorModal(job, { onSaved: reload }));
  container.querySelector('#jdDuplicate').addEventListener('click', async () => {
    const copy = await duplicateJob(job.id);
    if (copy) {
      await logActivity({ type: 'job', entityType: 'job', entityId: copy.id, message: `Duplicated "${job.title}"` });
      toast('Work order duplicated', { type: 'success' });
      navigate('job-detail', { jobId: copy.id });
    }
  });
  container.querySelector('#jdArchive')?.addEventListener('click', async () => {
    const next = { ...job, archived: !job.archived, version: (job.version || 1) + 1, updatedAt: Date.now() };
    next.history = [{ id: uuid(), action: next.archived ? 'Archived' : 'Restored from archive', at: Date.now() }, ...(next.history || [])];
    await putJob(next);
    toast(next.archived ? 'Work order archived' : 'Work order restored');
    await reload();
  });
  container.querySelector('#jdDelete')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Delete work order?',
      message: `Permanently delete "${job.title}" from local storage?`,
      confirmLabel: 'Delete',
      danger: true
    });
    if (!ok) return;
    await deleteJob(job.id);
    await logActivity({ type: 'job', entityType: 'job', entityId: job.id, message: `Deleted work order "${job.title}"` });
    toast('Work order deleted');
    await onDataChanged();
    navigate('jobs');
  });

  container.querySelector('#jdPrint').addEventListener('click', () => {
    const custSigHtml = renderSafeSignaturePreview(job.customerSignature || job.signature);
    const techSigHtml = renderSafeSignaturePreview(job.techSignature);
    const photoImgs = photos.filter((p) => p.kind !== 'document' && safeImageDataUrl(p.dataUrl));
    openPrintableReport({
      title: `Work Order — ${job.title}`,
      bodyHtml: `
        <div class="po-print-grid">
          <div><strong>Client:</strong> ${escapeHtml(job.client || '—')}</div>
          <div><strong>Address:</strong> ${escapeHtml(job.address || '—')}</div>
          <div><strong>Technician:</strong> ${escapeHtml(tech?.name || 'Unassigned')}</div>
          <div><strong>Status:</strong> ${escapeHtml(job.status)} (${escapeHtml(job.priority)})</div>
          <div><strong>Scheduled:</strong> ${escapeHtml(formatDate(job.scheduledFor))}</div>
          <div><strong>Due:</strong> ${escapeHtml(formatDate(job.dueDate))}</div>
        </div>
        <h2>Checklist</h2>
        <ul>
          ${(job.checklist || []).map((c) => `<li>${c.done ? '☑' : '☐'} ${escapeHtml(c.text)}</li>`).join('') || '<li>No items</li>'}
        </ul>
        <h2>Service Form</h2>
        <div class="po-print-grid">
          <div><strong>Hours:</strong> ${escapeHtml(job.form?.hours || '—')}</div>
          <div><strong>Parts / Filter:</strong> ${escapeHtml(job.form?.parts || job.form?.filterSize || '—')}</div>
          <div><strong>Serial / Asset:</strong> ${escapeHtml(job.form?.serial || '—')}</div>
          <div><strong>Notes:</strong> ${escapeHtml(job.form?.notes || '—')}</div>
        </div>
        ${photoImgs.length ? `<h2>Attached Photos (${photoImgs.length})</h2><div class="po-print-photos">${photoImgs.map((p) => `<img src="${safeImageDataUrl(p.dataUrl)}" alt="${escapeHtml(p.name)}" />`).join('')}</div>` : ''}
        <h2>Signatures</h2>
        <div class="po-print-grid">
          <div><strong>Customer</strong>${custSigHtml || '<p>Not signed</p>'}</div>
          <div><strong>Technician</strong>${techSigHtml || '<p>Not signed</p>'}</div>
        </div>
      `
    });
  });

  container.querySelector('#jdCompleteBtn').addEventListener('click', async () => {
    const now = Date.now();
    const updated = {
      ...job,
      status: 'complete',
      syncStatus: 'pending',
      version: (job.version || 1) + 1,
      updatedAt: now,
      history: [{ id: uuid(), action: 'Marked complete & queued for sync', at: now }, ...(job.history || [])]
    };
    await putJob(updated);
    await queueSyncOp({
      type: 'COMPLETE_JOB',
      jobId: updated.id,
      baseVersion: updated.version,
      payload: {
        title: updated.title,
        checklist: updated.checklist,
        form: updated.form,
        hasSignature: Boolean(updated.customerSignature || updated.signature),
        hasTechSignature: Boolean(updated.techSignature),
        completedAt: new Date(now).toISOString()
      }
    });
    await notifyUser({
      title: 'Work order completed',
      body: `"${updated.title}" queued for sync.`,
      level: 'success',
      entityType: 'job',
      entityId: updated.id
    });

    const spawned = await spawnNextRecurringJob(updated.id);
    if (spawned) {
      await logActivity({
        type: 'job',
        entityType: 'job',
        entityId: spawned.id,
        message: `Auto-scheduled next ${updated.recurrence} occurrence of "${updated.title}"`
      });
      toast(`Next ${updated.recurrence} job scheduled for ${formatDate(spawned.dueDate)}`, { type: 'success' });
    } else {
      toast(appState.isOnline ? 'Queued — processing sync…' : 'Saved offline — will sync when online');
    }

    if (appState.isOnline) {
      const res = await processOutbox();
      if (res.processed > 0) {
        toast(`Processed ${res.processed} sync item(s)`, { type: 'success' });
      }
    }
    await reload();
  });

  container.querySelectorAll('[data-jtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.jobTab = btn.dataset.jtab;
      renderJobDetailView(container, jobId, { onDataChanged });
    });
  });

  const body = container.querySelector('#jdTabBody');
  if (tab === 'overview') renderOverviewTab(body, job, tech, mapUrl, reload);
  if (tab === 'checklist') renderChecklistTab(body, job, reload);
  if (tab === 'form') renderFormTab(body, job, onDataChanged);
  if (tab === 'photos') renderMediaTab(body, job, photos, photoOutboxMap, reload);
  if (tab === 'signature') renderSignatureTab(body, job, reload);
  if (tab === 'location') renderLocationBillingTab(body, job, locations, linkedInvoices, mapUrl, reload);
}

function renderOverviewTab(el, job, tech, mapUrl, reload) {
  el.innerHTML = `
    <div class="po-grid-2">
      <section class="po-panel">
        <h2>Job Summary</h2>
        <dl class="po-dl">
          <div><dt>Technician</dt><dd>${escapeHtml(tech?.name || 'Unassigned')}</dd></div>
          <div><dt>Scheduled</dt><dd class="tabular">${escapeHtml(formatDate(job.scheduledFor))}</dd></div>
          <div><dt>Due Date</dt><dd class="tabular">${escapeHtml(formatDate(job.dueDate))}</dd></div>
          <div><dt>Est. Value</dt><dd class="tabular">${escapeHtml(formatCurrency(job.estimatedValue || 0, appState.settings.currency, appState.settings.locale))}</dd></div>
          <div><dt>Version</dt><dd class="tabular">v${job.version || 1}</dd></div>
          <div><dt>Sync Mode</dt><dd>${escapeHtml(job.remoteId ? `Synced (${job.remoteId})` : job.syncStatus || 'Local')}</dd></div>
        </dl>
        ${mapUrl ? `<a class="po-btn ghost sm" href="${mapUrl}" target="_blank" rel="noopener noreferrer">Open in Maps</a>` : ''}
      </section>

      <section class="po-panel">
        <h2>Field Notes</h2>
        <form id="noteForm" class="po-inline-form">
          <input id="noteInput" class="po-input" placeholder="Add timestamped note…" required />
          <button type="submit" class="po-btn primary sm">Add</button>
        </form>
        <ul class="po-list-clean">
          ${(job.notesLog || []).map((n) => `
            <li class="po-list-row">
              <div class="po-list-main">
                <span class="po-list-title">${escapeHtml(n.text)}</span>
                <span class="po-list-meta">${escapeHtml(n.author || 'Technician')} · ${escapeHtml(formatDateTime(n.at))}</span>
              </div>
            </li>
          `).join('') || '<li class="po-chart-empty">No notes recorded yet.</li>'}
        </ul>
      </section>
    </div>

    <section class="po-panel">
      <h2>Audit History</h2>
      <ul class="po-list-clean">
        ${(job.history || []).slice(0, 12).map((h) => `
          <li class="po-list-row">
            <span class="po-list-title">${escapeHtml(h.action)}</span>
            <span class="po-list-meta tabular">${escapeHtml(formatDateTime(h.at))}</span>
          </li>
        `).join('') || '<li class="po-chart-empty">No history events yet.</li>'}
      </ul>
    </section>
  `;

  el.querySelector('#noteForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = el.querySelector('#noteInput').value.trim();
    if (!text) return;
    const latest = await getJob(job.id);
    const now = Date.now();
    latest.notesLog = [{ id: uuid(), text, author: appState.settings.activeRole, at: now }, ...(latest.notesLog || [])];
    latest.history = [{ id: uuid(), action: 'Added field note', at: now }, ...(latest.history || [])];
    latest.version = (latest.version || 1) + 1;
    latest.updatedAt = now;
    await putJob(latest);
    toast('Note saved offline');
    await reload();
  });
}

function renderChecklistTab(el, job, reload) {
  const items = job.checklist || [];
  el.innerHTML = `
    <section class="po-panel">
      <div class="po-panel-head">
        <h2>Inspection Checklist</h2>
        <span class="po-meta-inline tabular">${items.filter((i) => i.done).length} of ${items.length} complete</span>
      </div>
      <form id="addChkForm" class="po-inline-form">
        <input id="addChkInput" class="po-input" placeholder="Add new checklist step…" required />
        <button type="submit" class="po-btn primary sm">Add Step</button>
      </form>
      <div class="po-checklist">
        ${items.map((item) => `
          <div class="po-check-row ${item.done ? 'done' : ''}" data-cid="${escapeHtml(item.id)}">
            <label class="po-check-label">
              <input type="checkbox" ${item.done ? 'checked' : ''} />
              <span>${escapeHtml(item.text)}</span>
            </label>
            <button type="button" class="po-icon-btn danger" data-del-chk="${escapeHtml(item.id)}" aria-label="Remove item">×</button>
          </div>
        `).join('') || '<div class="po-chart-empty">No checklist items yet. Add your first step above.</div>'}
      </div>
    </section>
  `;

  el.querySelector('#addChkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = el.querySelector('#addChkInput').value.trim();
    if (!text) return;
    const latest = await getJob(job.id);
    latest.checklist = [...(latest.checklist || []), { id: uuid(), text, done: false }];
    latest.updatedAt = Date.now();
    await putJob(latest);
    await reload();
  });

  el.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const cid = cb.closest('.po-check-row').dataset.cid;
      const latest = await getJob(job.id);
      const item = latest.checklist.find((c) => c.id === cid);
      if (item) {
        item.done = cb.checked;
        latest.updatedAt = Date.now();
        await putJob(latest);
        cb.closest('.po-check-row').classList.toggle('done', cb.checked);
      }
    });
  });

  el.querySelectorAll('[data-del-chk]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const latest = await getJob(job.id);
      latest.checklist = (latest.checklist || []).filter((c) => c.id !== btn.dataset.delChk);
      latest.updatedAt = Date.now();
      await putJob(latest);
      await reload();
    });
  });
}

function renderFormTab(el, job, onDataChanged) {
  const f = job.form || {};
  el.innerHTML = `
    <section class="po-panel">
      <div class="po-panel-head">
        <h2>Service Form</h2>
        <span class="po-meta-inline" id="formSaveHint">Auto-saves offline</span>
      </div>
      <div class="po-form-grid">
        <div class="po-field">
          <label for="f-hours">Hours on site</label>
          <input type="number" step="0.25" min="0" id="f-hours" value="${escapeHtml(f.hours || '')}" placeholder="e.g. 1.5" />
        </div>
        <div class="po-field">
          <label for="f-parts">Parts used / Filter size</label>
          <input type="text" id="f-parts" value="${escapeHtml(f.parts || f.filterSize || '')}" placeholder="Optional" />
        </div>
        <div class="po-field">
          <label for="f-serial">Serial / Asset ID</label>
          <input type="text" id="f-serial" value="${escapeHtml(f.serial || '')}" placeholder="Optional" />
        </div>
        <div class="po-field">
          <label for="f-pressure">Pressure / Reading</label>
          <input type="text" id="f-pressure" value="${escapeHtml(f.pressure || '')}" placeholder="e.g. 14.5 psi" />
        </div>
        <div class="po-field">
          <label for="f-temperature">Temperature</label>
          <input type="text" id="f-temperature" value="${escapeHtml(f.temperature || '')}" placeholder="e.g. 218 °F" />
        </div>
        <div class="po-field">
          <label for="f-inspector">Inspector / Tech Name</label>
          <input type="text" id="f-inspector" value="${escapeHtml(f.inspector || '')}" placeholder="Optional" />
        </div>
        <div class="po-field full">
          <label for="f-notes">Technician notes & observations</label>
          <textarea id="f-notes" rows="4" placeholder="Observations, issues, recommendations…">${escapeHtml(f.notes || '')}</textarea>
        </div>
      </div>
    </section>
  `;

  const fields = ['hours', 'parts', 'serial', 'pressure', 'temperature', 'inspector', 'notes'];
  const hint = el.querySelector('#formSaveHint');

  const persist = debounce(async () => {
    const latest = await getJob(job.id);
    if (!latest) return;
    latest.form = { ...(latest.form || {}) };
    for (const k of fields) {
      const input = el.querySelector(`#f-${k}`);
      if (input) latest.form[k] = input.value;
    }
    latest.updatedAt = Date.now();
    await putJob(latest);
    if (hint) hint.textContent = `Saved locally · ${new Date().toLocaleTimeString()}`;
    await onDataChanged();
  }, 220);

  fields.forEach((k) => {
    el.querySelector(`#f-${k}`)?.addEventListener('input', () => {
      if (hint) hint.textContent = 'Saving…';
      persist();
    });
  });
}

function renderMediaTab(el, job, photos, photoOutboxMap, reload) {
  el.innerHTML = `
    <section class="po-panel">
      <div class="po-panel-head">
        <h2>Photos & Documents</h2>
        <span class="po-meta-inline">Compressed offline before storage</span>
      </div>
      <div class="po-btn-row">
        <button type="button" class="po-btn primary sm" id="btnCapturePhoto">Capture Photo</button>
        <button type="button" class="po-btn ghost sm" id="btnUploadFiles">Upload Photos / Docs</button>
        <input type="file" id="cameraInput" accept="image/*" capture="environment" hidden />
        <input type="file" id="multiFileInput" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,text/csv" multiple hidden />
      </div>

      ${photos.length ? `
        <div class="po-media-grid">
          ${photos.map((p) => {
            const isDoc = p.kind === 'document';
            const imgSrc = !isDoc ? safeImageDataUrl(p.dataUrl) : '';
            const docHref = isDoc ? safeAttachmentDataUrl(p.dataUrl) : '';
            const op = photoOutboxMap?.[p.id];
            const syncLabel = op ? op.status : 'local';
            const syncCls = syncLabel === 'synced' ? 'text-success' : syncLabel === 'failed' ? 'text-danger' : 'text-gold';
            return `
              <div class="po-media-card">
                ${isDoc
                  ? `<div class="po-doc-tile"><span>${escapeHtml((p.mime || 'FILE').split('/').pop().toUpperCase())}</span></div>`
                  : (imgSrc
                      ? `<button type="button" class="po-media-preview-btn" data-preview="${escapeHtml(p.id)}"><img src="${imgSrc}" alt="${escapeHtml(p.name || 'Job photo')}" /></button>`
                      : '<div class="po-doc-tile"><span>IMG</span></div>')
                }
                <div class="po-media-meta">
                  <span class="truncate">${escapeHtml(p.name || 'Attachment')}</span>
                  <span class="muted tabular">${escapeHtml(formatBytes(p.size))}${p.compressed ? ' · compressed' : ''} · <span class="capitalize ${syncCls}">${escapeHtml(syncLabel)}</span></span>
                </div>
                <div class="po-media-actions">
                  ${docHref ? `<a class="po-link-btn" href="${docHref}" download="${escapeHtml(safeFilename(p.name, 'document'))}">Download</a>` : ''}
                  ${op && op.status === 'failed' ? `<button type="button" class="po-link-btn" data-retry-media="${escapeHtml(op.opId)}">Retry</button>` : ''}
                  <button type="button" class="po-link-btn text-danger" data-del-media="${escapeHtml(p.id)}">Remove</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : '<div class="po-chart-empty">No photos or documents attached yet.</div>'}
    </section>
  `;

  const processFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    let added = 0;
    for (const file of files) {
      const check = validateAttachmentFile(file);
      if (!check.ok) {
        toast(check.error, { type: 'error' });
        continue;
      }
      if (check.kind === 'photo') {
        const comp = await compressImageFile(file);
        const rec = {
          id: uuid(),
          jobId: job.id,
          kind: 'photo',
          dataUrl: comp.dataUrl,
          mime: comp.mime,
          name: file.name,
          size: comp.size,
          compressed: comp.compressed,
          createdAt: Date.now()
        };
        await putPhoto(rec);
        await queueSyncOp({
          type: 'ADD_PHOTO',
          jobId: job.id,
          photoId: rec.id,
          payload: { name: rec.name, size: rec.size, compressed: rec.compressed }
        });
      } else {
        const dataUrl = await readFileAsDataUrl(file);
        const rec = {
          id: uuid(),
          jobId: job.id,
          kind: 'document',
          dataUrl,
          mime: check.mime,
          name: file.name,
          size: file.size,
          compressed: false,
          createdAt: Date.now()
        };
        await putPhoto(rec);
        await queueSyncOp({
          type: 'ADD_DOCUMENT',
          jobId: job.id,
          photoId: rec.id,
          payload: { name: rec.name, size: rec.size, mime: rec.mime }
        });
      }
      added++;
    }
    if (added > 0) {
      toast(`Saved ${added} attachment${added === 1 ? '' : 's'} offline`, { type: 'success' });
      await reload();
    }
  };

  el.querySelector('#btnCapturePhoto').addEventListener('click', () => el.querySelector('#cameraInput').click());
  el.querySelector('#btnUploadFiles').addEventListener('click', () => el.querySelector('#multiFileInput').click());
  el.querySelector('#cameraInput').addEventListener('change', (e) => processFiles(e.target.files));
  el.querySelector('#multiFileInput').addEventListener('change', (e) => processFiles(e.target.files));

  el.querySelectorAll('[data-retry-media]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await retryOutboxOp(btn.dataset.retryMedia);
      toast('Retried attachment upload');
      await reload();
    });
  });

  el.querySelectorAll('[data-preview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = photos.find((x) => x.id === btn.dataset.preview);
      const safe = p ? safeImageDataUrl(p.dataUrl) : '';
      if (!safe) return;
      openModal({
        title: p.name || 'Photo Preview',
        size: 'lg',
        bodyHtml: `<img class="po-lightbox-img" src="${safe}" alt="${escapeHtml(p.name || 'Photo')}" /><p class="po-list-meta tabular" style="margin-top:10px">${escapeHtml(formatBytes(p.size))} · Captured ${escapeHtml(formatDateTime(p.createdAt))}</p>`
      });
    });
  });

  el.querySelectorAll('[data-del-media]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await deletePhoto(btn.dataset.delMedia);
      toast('Attachment removed');
      await reload();
    });
  });
}

function renderSignatureTab(el, job, reload) {
  const custSig = job.customerSignature || job.signature;
  const techSig = job.techSignature;

  el.innerHTML = `
    <div class="po-grid-2">
      ${buildPadSection('customer', 'Customer Signature', custSig)}
      ${buildPadSection('tech', 'Technician Signature', techSig)}
    </div>
  `;

  setupPad(el, 'customer', job, async (dataUrl, signerName) => {
    const latest = await getJob(job.id);
    const sigObj = { dataUrl, signerName: signerName || latest.client || 'Customer', signedAt: Date.now() };
    latest.customerSignature = sigObj;
    latest.signature = dataUrl; // preserve v1 compatibility
    latest.version = (latest.version || 1) + 1;
    latest.updatedAt = Date.now();
    await putJob(latest);
    await queueSyncOp({
      type: 'ADD_SIGNATURE',
      jobId: latest.id,
      baseVersion: latest.version,
      payload: { role: 'customer', signerName: sigObj.signerName, signedAt: sigObj.signedAt }
    });
    toast('Customer signature saved offline', { type: 'success' });
    await reload();
  });

  setupPad(el, 'tech', job, async (dataUrl, signerName) => {
    const latest = await getJob(job.id);
    const sigObj = { dataUrl, signerName: signerName || 'Technician', signedAt: Date.now() };
    latest.techSignature = sigObj;
    latest.version = (latest.version || 1) + 1;
    latest.updatedAt = Date.now();
    await putJob(latest);
    await queueSyncOp({
      type: 'ADD_SIGNATURE',
      jobId: latest.id,
      baseVersion: latest.version,
      payload: { role: 'technician', signerName: sigObj.signerName, signedAt: sigObj.signedAt }
    });
    toast('Technician signature saved offline', { type: 'success' });
    await reload();
  });
}

function buildPadSection(kind, title, saved) {
  const signerDefault = typeof saved === 'object' && saved?.signerName ? saved.signerName : '';
  return `
    <section class="po-panel">
      <h2>${escapeHtml(title)}</h2>
      <div class="po-field" style="margin-bottom:10px">
        <label for="signer-${kind}">Signer name</label>
        <input id="signer-${kind}" value="${escapeHtml(signerDefault)}" placeholder="Full name" />
      </div>
      <canvas id="canvas-${kind}" class="po-sig-canvas" width="460" height="170"></canvas>
      <div class="po-btn-row" style="margin-top:10px">
        <button type="button" class="po-btn ghost sm" id="clear-${kind}">Clear</button>
        <button type="button" class="po-btn primary sm" id="save-${kind}">Save Signature</button>
      </div>
      ${saved ? `<div style="margin-top:14px">${renderSafeSignaturePreview(saved)}</div>` : '<p class="po-list-meta" style="margin-top:10px">No signature on file yet.</p>'}
    </section>
  `;
}

function setupPad(root, kind, job, onSave) {
  const canvas = root.querySelector(`#canvas-${kind}`);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  ctx.strokeStyle = isLight ? '#141B26' : '#F4F3EF';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let drawing = false;
  let hasStroke = false;

  const getPos = (e) => {
    const r = canvas.getBoundingClientRect();
    const scaleX = canvas.width / r.width;
    const scaleY = canvas.height / r.height;
    const pt = e.touches ? e.touches[0] : e;
    return { x: (pt.clientX - r.left) * scaleX, y: (pt.clientY - r.top) * scaleY };
  };

  const start = (e) => {
    e.preventDefault();
    drawing = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const move = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    hasStroke = true;
  };
  const end = () => { drawing = false; };

  canvas.addEventListener('pointerdown', start);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', end);

  root.querySelector(`#clear-${kind}`).addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasStroke = false;
  });

  root.querySelector(`#save-${kind}`).addEventListener('click', async () => {
    if (!hasStroke) {
      toast('Please draw a signature before saving.', { type: 'error' });
      return;
    }
    const signerName = root.querySelector(`#signer-${kind}`).value.trim();
    const dataUrl = canvas.toDataURL('image/png');
    await onSave(dataUrl, signerName);
  });
}

function renderLocationBillingTab(el, job, locations, invoices, mapUrl, reload) {
  const consent = Boolean(appState.settings.gpsConsent);
  el.innerHTML = `
    <div class="po-grid-2">
      <section class="po-panel">
        <div class="po-panel-head">
          <h2>GPS Check-In / Out</h2>
          <span class="po-meta-inline">${consent ? 'Consent enabled' : 'Consent required'}</span>
        </div>
        <p class="po-list-meta" style="margin-bottom:12px">
          Coordinates are stored locally only when you explicitly consent in Settings and tap Check In or Check Out.
        </p>
        <div class="po-btn-row">
          <button type="button" class="po-btn primary sm" id="btnCheckIn">Check In</button>
          <button type="button" class="po-btn ghost sm" id="btnCheckOut">Check Out</button>
          ${mapUrl ? `<a class="po-btn ghost sm" href="${mapUrl}" target="_blank" rel="noopener noreferrer">Navigate</a>` : ''}
        </div>
        <ul class="po-list-clean" style="margin-top:12px">
          ${locations.map((l) => {
            const dist = (job.lat != null && job.lng != null)
              ? haversineKm(l.lat, l.lng, job.lat, job.lng)
              : null;
            return `
              <li class="po-list-row">
                <div class="po-list-main">
                  <span class="po-list-title capitalize">${escapeHtml(l.event)} · ${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}</span>
                  <span class="po-list-meta tabular">${escapeHtml(formatDateTime(l.recordedAt))}${dist != null ? ` · ${dist.toFixed(2)} km from site` : ''}</span>
                </div>
              </li>
            `;
          }).join('') || '<li class="po-chart-empty">No location check-ins recorded for this job.</li>'}
        </ul>
      </section>

      <section class="po-panel">
        <div class="po-panel-head">
          <h2>Linked Estimates & Invoices</h2>
          ${can('manageBilling') ? '<button type="button" class="po-btn primary sm" id="btnNewInvFromJob">New Invoice</button>' : ''}
        </div>
        <ul class="po-list-clean">
          ${invoices.map((inv) => {
            const totals = calculateInvoiceTotals(inv);
            return `
              <li class="po-list-row">
                <div class="po-list-main">
                  <span class="po-list-title">${escapeHtml(inv.number)} · ${escapeHtml(inv.docType)}</span>
                  <span class="po-list-meta capitalize">${escapeHtml(inv.status)} · ${escapeHtml(formatRelative(inv.updatedAt))}</span>
                </div>
                <span class="tabular"><strong>${escapeHtml(formatCurrency(totals.total, appState.settings.currency, appState.settings.locale))}</strong></span>
              </li>
            `;
          }).join('') || '<li class="po-chart-empty">No estimates or invoices linked to this job.</li>'}
        </ul>
      </section>
    </div>
  `;

  const recordGps = async (event) => {
    if (!appState.settings.gpsConsent) {
      toast('Enable GPS location consent in Settings first.', { type: 'error' });
      return;
    }
    if (!('geolocation' in navigator)) {
      toast('Geolocation is unavailable in this browser.', { type: 'error' });
      return;
    }
    toast('Requesting GPS fix…');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await putLocationEntry({
          jobId: job.id,
          technicianId: job.assignedTo || appState.settings.activeTechId,
          event,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy
        });
        await logActivity({
          type: 'gps',
          entityType: 'job',
          entityId: job.id,
          message: `Recorded ${event} coordinates on "${job.title}"`
        });
        toast(`GPS ${event} saved offline`, { type: 'success' });
        await reload();
      },
      (err) => toast(`Location denied or unavailable: ${err.message}`, { type: 'error' }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 }
    );
  };

  el.querySelector('#btnCheckIn').addEventListener('click', () => recordGps('check-in'));
  el.querySelector('#btnCheckOut').addEventListener('click', () => recordGps('check-out'));
  el.querySelector('#btnNewInvFromJob')?.addEventListener('click', () => {
    navigate('invoices', { createForJobId: job.id });
  });
}
