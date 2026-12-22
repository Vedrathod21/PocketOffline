/**
 * PocketOffline — Technician Management View
 * Team profiles, role assignment, working hours, availability & completion performance.
 */

import { getAllTechnicians, putTechnician, deleteTechnician, getAllJobs, logActivity } from '../db.js';
import { openModal, confirmDialog, toast, can, ROLE_LABELS } from '../store.js';
import { uuid, escapeHtml } from '../utils.js';

export async function renderTechniciansView(container, { onDataChanged }) {
  const [techs, jobs] = await Promise.all([getAllTechnicians(), getAllJobs()]);
  const activeJobs = jobs.filter((j) => !j.archived);

  container.innerHTML = `
    <div class="po-page-head">
      <div>
        <h1 class="po-page-title">Technicians</h1>
        <p class="po-page-sub tabular">${techs.length} team members · role access & dispatch availability</p>
      </div>
      <div class="po-page-actions">
        ${can('manageTeam') ? '<button type="button" class="po-btn primary" id="techNewBtn">Add Technician</button>' : ''}
      </div>
    </div>

    ${techs.length === 0 ? `
      <div class="po-empty-panel">
        <h2>No technicians yet</h2>
        <p>Add team members to assign work orders, track completion performance, and manage working hours.</p>
        ${can('manageTeam') ? '<button type="button" class="po-btn primary" id="techEmptyNew">Add Technician</button>' : ''}
      </div>
    ` : `
      <div class="po-card-grid">
        ${techs.map((t) => {
          const assigned = activeJobs.filter((j) => j.assignedTo === t.id);
          const completed = assigned.filter((j) => j.status === 'complete').length;
          const hours = assigned.reduce((s, j) => s + (Number(j.form?.hours) || 0), 0);
          const statusLabel = t.status === 'available' ? 'Available' : t.status === 'on_job' ? 'On Job' : 'Off Duty';
          const statusCls = t.status === 'available' ? 'text-success' : t.status === 'on_job' ? 'text-gold' : '';
          return `
            <article class="po-job-card">
              <div class="po-job-card-top">
                <span class="po-meta-inline ${statusCls}">${statusLabel}</span>
                <span class="po-meta-inline">${escapeHtml(ROLE_LABELS[t.role] || t.role)}</span>
              </div>
              <h3 class="po-job-card-title">${escapeHtml(t.name)}</h3>
              <p class="po-job-card-client">${escapeHtml(t.specialty || 'Field Specialist')}</p>
              <div class="po-job-card-meta tabular">
                <span>${completed}/${assigned.length} jobs done</span>
                <span aria-hidden="true">·</span>
                <span>${hours.toFixed(1)} hrs logged</span>
              </div>
              <p class="po-meta-inline" style="margin-top:6px">${escapeHtml(t.workingHours || `${t.hoursPerWeek || 40} hrs/wk`)}</p>
              ${can('manageTeam') ? `
                <div class="po-job-card-foot">
                  <button type="button" class="po-link-btn" data-toggle-tech="${escapeHtml(t.id)}">Cycle Status</button>
                  <div class="po-btn-row" style="gap:10px">
                    <button type="button" class="po-link-btn" data-edit-tech="${escapeHtml(t.id)}">Edit</button>
                    <button type="button" class="po-link-btn text-danger" data-del-tech="${escapeHtml(t.id)}">Remove</button>
                  </div>
                </div>
              ` : ''}
            </article>
          `;
        }).join('')}
      </div>
    `}
  `;

  const openEditor = (existing = null) => {
    openModal({
      title: existing ? 'Edit Technician' : 'Add Technician',
      bodyHtml: `
        <form id="techForm" class="po-form-grid">
          <div class="po-field full">
            <label for="tf-name">Full name *</label>
            <input id="tf-name" required value="${escapeHtml(existing?.name || '')}" />
          </div>
          <div class="po-field">
            <label for="tf-role">Role</label>
            <select id="tf-role">
              <option value="admin" ${existing?.role === 'admin' ? 'selected' : ''}>Admin</option>
              <option value="dispatcher" ${existing?.role === 'dispatcher' ? 'selected' : ''}>Dispatcher</option>
              <option value="technician" ${!existing || existing?.role === 'technician' ? 'selected' : ''}>Field Tech</option>
            </select>
          </div>
          <div class="po-field">
            <label for="tf-status">Availability</label>
            <select id="tf-status">
              <option value="available" ${existing?.status === 'available' ? 'selected' : ''}>Available</option>
              <option value="on_job" ${existing?.status === 'on_job' ? 'selected' : ''}>On Job</option>
              <option value="off_duty" ${existing?.status === 'off_duty' ? 'selected' : ''}>Off Duty</option>
            </select>
          </div>
          <div class="po-field">
            <label for="tf-email">Email</label>
            <input id="tf-email" type="email" value="${escapeHtml(existing?.email || '')}" />
          </div>
          <div class="po-field">
            <label for="tf-phone">Phone</label>
            <input id="tf-phone" value="${escapeHtml(existing?.phone || '')}" />
          </div>
          <div class="po-field">
            <label for="tf-spec">Specialty</label>
            <input id="tf-spec" value="${escapeHtml(existing?.specialty || '')}" placeholder="e.g. HVAC, Electrical" />
          </div>
          <div class="po-field">
            <label for="tf-hours">Working hours</label>
            <input id="tf-hours" value="${escapeHtml(existing?.workingHours || 'Mon–Fri · 08:00–16:30')}" />
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="po-btn ghost" data-modal-close="cancel">Cancel</button>
        <button type="submit" form="techForm" class="po-btn primary">${existing ? 'Save' : 'Add Technician'}</button>
      `,
      onMount: (modal, close) => {
        modal.querySelector('#techForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const rec = {
            ...(existing || { id: uuid(), createdAt: Date.now() }),
            name: modal.querySelector('#tf-name').value.trim(),
            role: modal.querySelector('#tf-role').value,
            status: modal.querySelector('#tf-status').value,
            email: modal.querySelector('#tf-email').value.trim(),
            phone: modal.querySelector('#tf-phone').value.trim(),
            specialty: modal.querySelector('#tf-spec').value.trim(),
            workingHours: modal.querySelector('#tf-hours').value.trim(),
            updatedAt: Date.now()
          };
          await putTechnician(rec);
          await logActivity({ type: 'team', entityType: 'technician', entityId: rec.id, message: `${existing ? 'Updated' : 'Added'} technician "${rec.name}"` });
          close();
          toast('Technician saved', { type: 'success' });
          await onDataChanged();
          await renderTechniciansView(container, { onDataChanged });
        });
      }
    });
  };

  container.querySelector('#techNewBtn')?.addEventListener('click', () => openEditor());
  container.querySelector('#techEmptyNew')?.addEventListener('click', () => openEditor());
  container.querySelectorAll('[data-edit-tech]').forEach((b) => {
    b.addEventListener('click', () => {
      const t = techs.find((x) => x.id === b.dataset.editTech);
      if (t) openEditor(t);
    });
  });
  container.querySelectorAll('[data-toggle-tech]').forEach((b) => {
    b.addEventListener('click', async () => {
      const t = techs.find((x) => x.id === b.dataset.toggleTech);
      if (!t) return;
      const order = ['available', 'on_job', 'off_duty'];
      t.status = order[(order.indexOf(t.status) + 1) % order.length];
      t.updatedAt = Date.now();
      await putTechnician(t);
      toast(`${t.name} marked ${t.status.replace('_', ' ')}`);
      await renderTechniciansView(container, { onDataChanged });
    });
  });
  container.querySelectorAll('[data-del-tech]').forEach((b) => {
    b.addEventListener('click', async () => {
      const t = techs.find((x) => x.id === b.dataset.delTech);
      if (!t) return;
      const ok = await confirmDialog({
        title: 'Remove technician?',
        message: `Remove "${t.name}" from the team list?`,
        confirmLabel: 'Remove',
        danger: true
      });
      if (!ok) return;
      await deleteTechnician(t.id);
      toast('Technician removed');
      await onDataChanged();
      await renderTechniciansView(container, { onDataChanged });
    });
  });
}
