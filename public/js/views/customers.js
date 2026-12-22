/**
 * PocketOffline — Customer CRM View
 * Profiles, multiple service addresses, assets, communication logs & service history.
 */

import {
  getAllCustomers, putCustomer, deleteCustomer, getAllJobs, getAllInvoices, logActivity
} from '../db.js';
import { openModal, confirmDialog, toast, navigate, appState, can } from '../store.js';
import { openJobEditorModal } from './jobs.js';
import {
  uuid, escapeHtml, formatDate, formatDateTime, formatCurrency, debounce, calculateInvoiceTotals, buildGoogleMapsUrl, safeHttpUrl
} from '../utils.js';

let searchQuery = '';

export async function renderCustomersView(container, { onDataChanged }) {
  const [customers, jobs, invoices] = await Promise.all([
    getAllCustomers(),
    getAllJobs(),
    getAllInvoices()
  ]);

  const filtered = customers.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return `${c.name} ${c.contactName || ''} ${c.email || ''} ${c.phone || ''}`.toLowerCase().includes(q);
  });

  container.innerHTML = `
    <div class="po-page-head">
      <div>
        <h1 class="po-page-title">Customers</h1>
        <p class="po-page-sub tabular">${customers.length} profiles · service addresses, assets & history</p>
      </div>
      <div class="po-page-actions">
        <button type="button" class="po-btn primary" id="custNewBtn">Add Customer</button>
      </div>
    </div>

    <div class="po-toolbar">
      <input type="search" id="custSearch" class="po-input" placeholder="Search customers, contacts, email…" value="${escapeHtml(searchQuery)}" />
    </div>

    ${filtered.length === 0 ? `
      <div class="po-empty-panel">
        <h2>No customer profiles yet</h2>
        <p>Add customers to manage multiple service sites, installed equipment, notes, and service history offline.</p>
        <button type="button" class="po-btn primary" id="custEmptyNew">Add Customer</button>
      </div>
    ` : `
      <div class="po-card-grid">
        ${filtered.map((c) => {
          const cJobs = jobs.filter((j) => j.customerId === c.id || j.client === c.name);
          const cInvs = invoices.filter((i) => i.customerId === c.id && i.docType !== 'estimate');
          const spend = cInvs.reduce((s, i) => s + calculateInvoiceTotals(i).total, 0);
          return `
            <article class="po-job-card" data-cust-id="${escapeHtml(c.id)}">
              <div class="po-job-card-top">
                <span class="po-meta-inline">${(c.addresses || []).length} site${(c.addresses || []).length === 1 ? '' : 's'}</span>
                <span class="po-meta-inline tabular">${(c.assets || []).length} asset${(c.assets || []).length === 1 ? '' : 's'}</span>
              </div>
              <h3 class="po-job-card-title">${escapeHtml(c.name)}</h3>
              <p class="po-job-card-client">${escapeHtml(c.contactName || 'Primary contact')}${c.phone ? ` · ${escapeHtml(c.phone)}` : ''}</p>
              <div class="po-job-card-meta tabular">
                <span>${cJobs.length} job${cJobs.length === 1 ? '' : 's'}</span>
                <span aria-hidden="true">·</span>
                <span>${escapeHtml(formatCurrency(spend, appState.settings.currency, appState.settings.locale))} billed</span>
              </div>
              <div class="po-job-card-foot">
                <span class="po-meta-inline">${escapeHtml(c.email || 'No email')}</span>
                <button type="button" class="po-link-btn" data-open-cust="${escapeHtml(c.id)}">View profile →</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `}
  `;

  const openEditor = (existing = null) => {
    openModal({
      title: existing ? 'Edit Customer' : 'Add Customer Profile',
      size: 'md',
      bodyHtml: `
        <form id="custForm" class="po-form-grid">
          <div class="po-field full">
            <label for="cf-name">Organization / customer name *</label>
            <input id="cf-name" required value="${escapeHtml(existing?.name || '')}" />
          </div>
          <div class="po-field">
            <label for="cf-contact">Contact person</label>
            <input id="cf-contact" value="${escapeHtml(existing?.contactName || '')}" />
          </div>
          <div class="po-field">
            <label for="cf-phone">Phone</label>
            <input id="cf-phone" value="${escapeHtml(existing?.phone || '')}" />
          </div>
          <div class="po-field full">
            <label for="cf-email">Email</label>
            <input id="cf-email" type="email" value="${escapeHtml(existing?.email || '')}" />
          </div>
          ${!existing ? `
            <div class="po-field full">
              <label for="cf-address">Primary service address</label>
              <input id="cf-address" placeholder="Street address, site label" />
            </div>
          ` : ''}
          <div class="po-field full">
            <label for="cf-notes">Account notes</label>
            <textarea id="cf-notes" rows="3">${escapeHtml(existing?.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="po-btn ghost" data-modal-close="cancel">Cancel</button>
        <button type="submit" form="custForm" class="po-btn primary">${existing ? 'Save' : 'Create Customer'}</button>
      `,
      onMount: (modal, close) => {
        modal.querySelector('#custForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = modal.querySelector('#cf-name').value.trim();
          if (!name) return;
          const addr = modal.querySelector('#cf-address')?.value.trim();
          const rec = {
            ...(existing || { id: uuid(), addresses: [], assets: [], comms: [], createdAt: Date.now() }),
            name,
            contactName: modal.querySelector('#cf-contact').value.trim(),
            phone: modal.querySelector('#cf-phone').value.trim(),
            email: modal.querySelector('#cf-email').value.trim(),
            notes: modal.querySelector('#cf-notes').value.trim(),
            updatedAt: Date.now()
          };
          if (!existing && addr) {
            rec.addresses.push({ id: uuid(), label: 'Primary Site', address: addr, lat: null, lng: null });
          }
          await putCustomer(rec);
          await logActivity({ type: 'customer', entityType: 'customer', entityId: rec.id, message: `${existing ? 'Updated' : 'Added'} customer "${rec.name}"` });
          close();
          toast('Customer saved offline', { type: 'success' });
          await onDataChanged();
          await renderCustomersView(container, { onDataChanged });
        });
      }
    });
  };

  const openProfile = (cust) => {
    const cJobs = jobs.filter((j) => j.customerId === cust.id || j.client === cust.name);
    openModal({
      title: cust.name,
      size: 'lg',
      bodyHtml: `
        <div class="po-btn-row" style="margin-bottom:14px">
          <button type="button" class="po-btn primary sm" id="cpNewJob">New Job for Customer</button>
          <button type="button" class="po-btn ghost sm" id="cpEdit">Edit Profile</button>
          ${can('deleteJobs') ? '<button type="button" class="po-btn danger sm" id="cpDelete">Delete</button>' : ''}
        </div>
        <p class="po-page-sub" style="margin-bottom:14px">${escapeHtml(cust.contactName || '')} ${cust.phone ? `· ${escapeHtml(cust.phone)}` : ''} ${cust.email ? `· ${escapeHtml(cust.email)}` : ''}</p>
        ${cust.notes ? `<p class="po-modal-copy" style="margin-bottom:16px">${escapeHtml(cust.notes)}</p>` : ''}

        <div class="po-grid-2">
          <div>
            <h4>Service Addresses</h4>
            <ul class="po-list-clean">
              ${(cust.addresses || []).map((a) => {
                const map = safeHttpUrl(buildGoogleMapsUrl(a));
                return `
                  <li class="po-list-row">
                    <div class="po-list-main">
                      <span class="po-list-title">${escapeHtml(a.label || 'Site')}</span>
                      <span class="po-list-meta">${escapeHtml(a.address)}</span>
                    </div>
                    ${map ? `<a class="po-link-btn" href="${map}" target="_blank" rel="noopener noreferrer">Map</a>` : ''}
                  </li>
                `;
              }).join('') || '<li class="po-chart-empty">No addresses yet</li>'}
            </ul>
            <form id="addAddrForm" class="po-inline-form" style="margin-top:8px">
              <input id="aaLabel" class="po-input" placeholder="Label (e.g. Roof)" />
              <input id="aaAddr" class="po-input" placeholder="Address" required />
              <button type="submit" class="po-btn ghost sm">Add</button>
            </form>
          </div>

          <div>
            <h4>Installed Assets</h4>
            <ul class="po-list-clean">
              ${(cust.assets || []).map((a) => `
                <li class="po-list-row">
                  <div class="po-list-main">
                    <span class="po-list-title">${escapeHtml(a.name)}</span>
                    <span class="po-list-meta">Serial: ${escapeHtml(a.serial || '—')} · ${escapeHtml(a.installed || '')}</span>
                  </div>
                </li>
              `).join('') || '<li class="po-chart-empty">No assets tracked</li>'}
            </ul>
            <form id="addAssetForm" class="po-inline-form" style="margin-top:8px">
              <input id="asName" class="po-input" placeholder="Asset name" required />
              <input id="asSerial" class="po-input" placeholder="Serial" />
              <button type="submit" class="po-btn ghost sm">Add</button>
            </form>
          </div>
        </div>

        <h4 style="margin-top:18px">Communication Log</h4>
        <form id="addCommForm" class="po-inline-form" style="margin-bottom:8px">
          <select id="cmChannel" class="po-select" style="max-width:120px">
            <option>Phone</option><option>Email</option><option>SMS</option><option>On-Site</option>
          </select>
          <input id="cmNote" class="po-input" placeholder="Summary of call, email, or visit…" required />
          <button type="submit" class="po-btn ghost sm">Log</button>
        </form>
        <ul class="po-list-clean">
          ${(cust.comms || []).map((cm) => `
            <li class="po-list-row">
              <div class="po-list-main">
                <span class="po-list-title">${escapeHtml(cm.channel)} — ${escapeHtml(cm.note)}</span>
                <span class="po-list-meta tabular">${escapeHtml(formatDateTime(cm.at))}</span>
              </div>
            </li>
          `).join('') || '<li class="po-chart-empty">No communications logged yet.</li>'}
        </ul>

        <h4 style="margin-top:18px">Service History (${cJobs.length})</h4>
        <ul class="po-list-clean">
          ${cJobs.map((j) => `
            <li class="po-list-row">
              <div class="po-list-main">
                <span class="po-list-title">${escapeHtml(j.title)}</span>
                <span class="po-list-meta capitalize">${escapeHtml(j.status)} · ${escapeHtml(formatDate(j.updatedAt))}</span>
              </div>
              <button type="button" class="po-link-btn" data-jump-job="${escapeHtml(j.id)}">Open</button>
            </li>
          `).join('') || '<li class="po-chart-empty">No service jobs yet.</li>'}
        </ul>
      `,
      onMount: (modal, close) => {
        modal.querySelector('#cpEdit').addEventListener('click', () => { close(); openEditor(cust); });
        modal.querySelector('#cpNewJob').addEventListener('click', () => {
          close();
          openJobEditorModal(null, {
            prefillCustomer: cust,
            onSaved: async (created) => {
              await onDataChanged();
              navigate('job-detail', { jobId: created.id });
            }
          });
        });
        modal.querySelector('#cpDelete')?.addEventListener('click', async () => {
          const ok = await confirmDialog({
            title: 'Delete customer?',
            message: `Remove "${cust.name}" from local CRM? Existing jobs remain intact.`,
            confirmLabel: 'Delete',
            danger: true
          });
          if (!ok) return;
          await deleteCustomer(cust.id);
          close();
          toast('Customer deleted');
          await onDataChanged();
          await renderCustomersView(container, { onDataChanged });
        });
        modal.querySelector('#addAddrForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const label = modal.querySelector('#aaLabel').value.trim() || 'Service Site';
          const address = modal.querySelector('#aaAddr').value.trim();
          if (!address) return;
          cust.addresses = [...(cust.addresses || []), { id: uuid(), label, address, lat: null, lng: null }];
          cust.updatedAt = Date.now();
          await putCustomer(cust);
          openProfile(cust);
        });
        modal.querySelector('#addAssetForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = modal.querySelector('#asName').value.trim();
          const serial = modal.querySelector('#asSerial').value.trim();
          if (!name) return;
          cust.assets = [...(cust.assets || []), { id: uuid(), name, serial, installed: new Date().toISOString().slice(0, 10) }];
          cust.updatedAt = Date.now();
          await putCustomer(cust);
          openProfile(cust);
        });
        modal.querySelector('#addCommForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const channel = modal.querySelector('#cmChannel').value;
          const note = modal.querySelector('#cmNote').value.trim();
          if (!note) return;
          cust.comms = [{ id: uuid(), channel, note, at: Date.now() }, ...(cust.comms || [])];
          cust.updatedAt = Date.now();
          await putCustomer(cust);
          openProfile(cust);
        });
        modal.querySelectorAll('[data-jump-job]').forEach((b) => {
          b.addEventListener('click', () => {
            close();
            navigate('job-detail', { jobId: b.dataset.jumpJob });
          });
        });
      }
    });
  };

  container.querySelector('#custNewBtn')?.addEventListener('click', () => openEditor());
  container.querySelector('#custEmptyNew')?.addEventListener('click', () => openEditor());
  const si = container.querySelector('#custSearch');
  si?.addEventListener('input', debounce(() => {
    searchQuery = si.value;
    renderCustomersView(container, { onDataChanged });
  }, 180));
  container.querySelectorAll('[data-open-cust]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cust = customers.find((c) => c.id === btn.dataset.openCust);
      if (cust) openProfile(cust);
    });
  });
}
