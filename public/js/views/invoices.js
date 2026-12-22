/**
 * PocketOffline — Estimates, Invoices & Offline Payment Ledger
 * Line items, tax, discounts, manual payment tracking (no fake gateway charges),
 * printable PDF-ready documents, and CSV export.
 */

import {
  getAllInvoices, putInvoice, deleteInvoice, getAllCustomers, getAllJobs, logActivity
} from '../db.js';
import {
  appState, can, openModal, confirmDialog, toast, openPrintableReport
} from '../store.js';
import {
  uuid, escapeHtml, formatCurrency, formatDate, toDateInputValue, fromDateInputValue,
  calculateInvoiceTotals, toCsv, downloadFile
} from '../utils.js';

let filterType = 'all'; // all | invoice | estimate

export async function renderInvoicesView(container, { onDataChanged, createForJobId = null } = {}) {
  const [invoices, customers, jobs] = await Promise.all([
    getAllInvoices(),
    getAllCustomers(),
    getAllJobs()
  ]);
  const { currency, locale } = appState.settings;
  const filtered = invoices.filter((inv) => filterType === 'all' || inv.docType === filterType);

  let totalCollected = 0;
  let totalOutstanding = 0;
  let totalEstimates = 0;
  for (const inv of invoices) {
    const totals = calculateInvoiceTotals(inv);
    if (inv.docType === 'estimate') {
      totalEstimates += totals.total;
    } else {
      const paid = (inv.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
      totalCollected += paid;
      totalOutstanding += Math.max(0, totals.total - paid);
    }
  }

  container.innerHTML = `
    <div class="po-page-head">
      <div>
        <h1 class="po-page-title">Estimates & Invoices</h1>
        <p class="po-page-sub">Offline billing ledger · Payment gateway integration requires backend credentials</p>
      </div>
      <div class="po-page-actions">
        ${can('exportData') ? '<button type="button" class="po-btn ghost" id="invExportCsv">Export CSV</button>' : ''}
        ${can('manageBilling') ? '<button type="button" class="po-btn ghost" id="estNewBtn">New Estimate</button><button type="button" class="po-btn primary" id="invNewBtn">New Invoice</button>' : ''}
      </div>
    </div>

    <div class="po-kpi-grid cols-3">
      <div class="po-kpi-card">
        <span class="po-kpi-label">Collected (Ledger)</span>
        <span class="po-kpi-value tabular">${escapeHtml(formatCurrency(totalCollected, currency, locale))}</span>
        <span class="po-kpi-meta">Manually recorded offline receipts</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Outstanding Invoices</span>
        <span class="po-kpi-value tabular">${escapeHtml(formatCurrency(totalOutstanding, currency, locale))}</span>
        <span class="po-kpi-meta">Awaiting settlement</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Open Estimates</span>
        <span class="po-kpi-value tabular">${escapeHtml(formatCurrency(totalEstimates, currency, locale))}</span>
        <span class="po-kpi-meta">${invoices.filter((i) => i.docType === 'estimate').length} quoted</span>
      </div>
    </div>

    <div class="po-segmented" role="tablist" aria-label="Filter documents">
      ${[['all', 'All'], ['invoice', 'Invoices'], ['estimate', 'Estimates']].map(([k, lbl]) => `
        <button type="button" class="po-seg-btn ${filterType === k ? 'active' : ''}" data-ftype="${k}">${lbl}</button>
      `).join('')}
    </div>

    ${filtered.length === 0 ? `
      <div class="po-empty-panel">
        <h2>No documents yet</h2>
        <p>Create an estimate or invoice offline with itemized pricing, discounts, taxes, and printable PDF reports.</p>
      </div>
    ` : `
      <div class="po-table-wrap">
        <table class="po-table">
          <thead>
            <tr>
              <th>Number</th>
              <th>Type</th>
              <th>Customer</th>
              <th>Status</th>
              <th>Due</th>
              <th class="text-right">Total</th>
              <th class="text-right">Balance</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((inv) => {
              const t = calculateInvoiceTotals(inv);
              const paid = (inv.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
              const balance = Math.max(0, t.total - paid);
              const statusCls = inv.status === 'paid' || inv.status === 'approved' ? 'text-success' : inv.status === 'unpaid' ? 'text-gold' : '';
              return `
                <tr>
                  <td class="tabular"><strong>${escapeHtml(inv.number)}</strong></td>
                  <td class="capitalize">${escapeHtml(inv.docType)}</td>
                  <td>${escapeHtml(inv.customerName || '—')}</td>
                  <td class="capitalize ${statusCls}">${escapeHtml(inv.status)}</td>
                  <td class="tabular">${escapeHtml(formatDate(inv.dueDate))}</td>
                  <td class="text-right tabular">${escapeHtml(formatCurrency(t.total, currency, locale))}</td>
                  <td class="text-right tabular">${inv.docType === 'estimate' ? '—' : escapeHtml(formatCurrency(balance, currency, locale))}</td>
                  <td class="text-right po-actions-cell">
                    <button type="button" class="po-link-btn" data-print-inv="${escapeHtml(inv.id)}">Print</button>
                    ${can('manageBilling') ? `<button type="button" class="po-link-btn" data-edit-inv="${escapeHtml(inv.id)}">Edit</button>` : ''}
                    ${can('manageBilling') && inv.docType === 'estimate' && !inv.convertedInvoiceId ? `<button type="button" class="po-link-btn" data-convert-est="${escapeHtml(inv.id)}">Convert to Invoice</button>` : ''}
                    ${can('manageBilling') && inv.docType === 'invoice' && balance > 0 ? `<button type="button" class="po-link-btn" data-pay-inv="${escapeHtml(inv.id)}">Record Payment</button>` : ''}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `}
  `;

  const openEditor = (existing = null, defaultType = 'invoice', prefillJob = null) => {
    const items = existing?.items?.length
      ? existing.items.map((x) => ({ ...x }))
      : [{ id: uuid(), description: prefillJob ? prefillJob.title : 'Service Labor', qty: 1, unitPrice: prefillJob?.estimatedValue || 0 }];
    const numDefault = existing?.number || `${defaultType === 'estimate' ? 'EST' : 'INV'}-${Math.floor(1000 + Math.random() * 8999)}`;

    openModal({
      title: existing ? `Edit ${existing.number}` : (defaultType === 'estimate' ? 'New Estimate' : 'New Invoice'),
      size: 'lg',
      bodyHtml: `
        <form id="invForm" class="po-form-grid">
          <div class="po-field">
            <label for="iv-num">Document #</label>
            <input id="iv-num" required value="${escapeHtml(numDefault)}" />
          </div>
          <div class="po-field">
            <label for="iv-type">Type</label>
            <select id="iv-type">
              <option value="invoice" ${(existing?.docType || defaultType) === 'invoice' ? 'selected' : ''}>Invoice</option>
              <option value="estimate" ${(existing?.docType || defaultType) === 'estimate' ? 'selected' : ''}>Estimate</option>
            </select>
          </div>
          <div class="po-field">
            <label for="iv-cust">Customer</label>
            <select id="iv-cust">
              <option value="">Custom client</option>
              ${customers.map((c) => `<option value="${escapeHtml(c.id)}" ${(existing?.customerId || prefillJob?.customerId) === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="po-field">
            <label for="iv-custname">Client name *</label>
            <input id="iv-custname" required value="${escapeHtml(existing?.customerName || prefillJob?.client || '')}" />
          </div>
          <div class="po-field">
            <label for="iv-job">Linked job</label>
            <select id="iv-job">
              <option value="">None</option>
              ${jobs.map((j) => `<option value="${escapeHtml(j.id)}" ${(existing?.jobId || prefillJob?.id) === j.id ? 'selected' : ''}>${escapeHtml(j.title)}</option>`).join('')}
            </select>
          </div>
          <div class="po-field">
            <label for="iv-status">Status</label>
            <select id="iv-status">
              ${['draft', 'sent', 'approved', 'unpaid', 'partial', 'paid'].map((s) => `<option value="${s}" ${(existing?.status || (defaultType === 'estimate' ? 'draft' : 'unpaid')) === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}
            </select>
          </div>
          <div class="po-field">
            <label for="iv-due">Due date</label>
            <input id="iv-due" type="date" value="${toDateInputValue(existing?.dueDate || Date.now() + 14 * 86_400_000)}" />
          </div>
          <div class="po-field">
            <label for="iv-tax">Tax rate (%)</label>
            <input id="iv-tax" type="number" step="0.1" min="0" max="100" value="${escapeHtml(existing?.taxRate ?? appState.settings.defaultTaxRate)}" />
          </div>
          <div class="po-field">
            <label for="iv-disctype">Discount type</label>
            <select id="iv-disctype">
              <option value="amount" ${existing?.discountType !== 'percent' ? 'selected' : ''}>Flat (${escapeHtml(currency)})</option>
              <option value="percent" ${existing?.discountType === 'percent' ? 'selected' : ''}>Percent (%)</option>
            </select>
          </div>
          <div class="po-field">
            <label for="iv-discval">Discount value</label>
            <input id="iv-discval" type="number" step="0.01" min="0" value="${escapeHtml(existing?.discountValue ?? 0)}" />
          </div>

          <div class="po-field full">
            <div class="po-panel-head" style="margin-bottom:6px">
              <label>Line items</label>
              <button type="button" class="po-link-btn" id="ivAddItem">+ Add line item</button>
            </div>
            <div id="ivItemsWrap"></div>
          </div>

          <div class="po-field full">
            <div class="po-totals-box" id="ivTotalsBox"></div>
          </div>

          <div class="po-field full">
            <label for="iv-notes">Notes / Payment terms</label>
            <textarea id="iv-notes" rows="2">${escapeHtml(existing?.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `
        ${existing ? '<button type="button" class="po-btn danger" id="ivDeleteBtn" style="margin-right:auto">Delete</button>' : ''}
        <button type="button" class="po-btn ghost" data-modal-close="cancel">Cancel</button>
        <button type="submit" form="invForm" class="po-btn primary">Save Document</button>
      `,
      onMount: (modal, close) => {
        const itemsWrap = modal.querySelector('#ivItemsWrap');
        const totalsBox = modal.querySelector('#ivTotalsBox');

        const refreshTotals = () => {
          const calc = calculateInvoiceTotals({
            items,
            taxRate: Number(modal.querySelector('#iv-tax').value) || 0,
            discountType: modal.querySelector('#iv-disctype').value,
            discountValue: Number(modal.querySelector('#iv-discval').value) || 0
          });
          totalsBox.innerHTML = `
            <div><span>Subtotal</span><span class="tabular">${escapeHtml(formatCurrency(calc.subtotal, currency, locale))}</span></div>
            <div><span>Discount</span><span class="tabular">-${escapeHtml(formatCurrency(calc.discount, currency, locale))}</span></div>
            <div><span>Tax</span><span class="tabular">${escapeHtml(formatCurrency(calc.tax, currency, locale))}</span></div>
            <div class="total"><span>Total</span><span class="tabular">${escapeHtml(formatCurrency(calc.total, currency, locale))}</span></div>
          `;
        };

        const renderItems = () => {
          itemsWrap.innerHTML = items.map((it, idx) => `
            <div class="po-line-item" data-idx="${idx}">
              <input class="po-input" data-f="description" placeholder="Description" value="${escapeHtml(it.description)}" />
              <input class="po-input" data-f="qty" type="number" step="0.25" min="0" value="${escapeHtml(it.qty)}" placeholder="Qty" />
              <input class="po-input" data-f="unitPrice" type="number" step="0.01" min="0" value="${escapeHtml(it.unitPrice)}" placeholder="Price" />
              <button type="button" class="po-icon-btn danger" data-rm="${idx}" aria-label="Remove line">×</button>
            </div>
          `).join('');
          itemsWrap.querySelectorAll('input').forEach((inp) => {
            inp.addEventListener('input', () => {
              const idx = Number(inp.closest('.po-line-item').dataset.idx);
              const f = inp.dataset.f;
              items[idx][f] = f === 'description' ? inp.value : Number(inp.value) || 0;
              refreshTotals();
            });
          });
          itemsWrap.querySelectorAll('[data-rm]').forEach((b) => {
            b.addEventListener('click', () => {
              items.splice(Number(b.dataset.rm), 1);
              if (!items.length) items.push({ id: uuid(), description: '', qty: 1, unitPrice: 0 });
              renderItems();
              refreshTotals();
            });
          });
        };

        renderItems();
        refreshTotals();

        modal.querySelector('#iv-cust').addEventListener('change', (e) => {
          const c = customers.find((x) => x.id === e.target.value);
          if (c) modal.querySelector('#iv-custname').value = c.name;
        });
        modal.querySelector('#ivAddItem').addEventListener('click', () => {
          items.push({ id: uuid(), description: '', qty: 1, unitPrice: 0 });
          renderItems();
        });
        ['#iv-tax', '#iv-disctype', '#iv-discval'].forEach((sel) => {
          modal.querySelector(sel).addEventListener('input', refreshTotals);
          modal.querySelector(sel).addEventListener('change', refreshTotals);
        });
        modal.querySelector('#ivDeleteBtn')?.addEventListener('click', async () => {
          const ok = await confirmDialog({
            title: 'Delete document?',
            message: `Delete ${existing.number} from local storage?`,
            confirmLabel: 'Delete',
            danger: true
          });
          if (!ok) return;
          await deleteInvoice(existing.id);
          close();
          toast('Document deleted');
          await onDataChanged();
          await renderInvoicesView(container, { onDataChanged });
        });

        modal.querySelector('#invForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const rec = {
            ...(existing || { id: uuid(), payments: [], createdAt: Date.now() }),
            number: modal.querySelector('#iv-num').value.trim(),
            docType: modal.querySelector('#iv-type').value,
            customerId: modal.querySelector('#iv-cust').value || null,
            customerName: modal.querySelector('#iv-custname').value.trim(),
            jobId: modal.querySelector('#iv-job').value || null,
            status: modal.querySelector('#iv-status').value,
            dueDate: fromDateInputValue(modal.querySelector('#iv-due').value),
            taxRate: Number(modal.querySelector('#iv-tax').value) || 0,
            discountType: modal.querySelector('#iv-disctype').value,
            discountValue: Number(modal.querySelector('#iv-discval').value) || 0,
            items: items.filter((i) => i.description.trim() || i.unitPrice > 0),
            notes: modal.querySelector('#iv-notes').value.trim(),
            updatedAt: Date.now()
          };
          await putInvoice(rec);
          await logActivity({ type: 'billing', entityType: 'invoice', entityId: rec.id, message: `Saved ${rec.docType} ${rec.number}` });
          close();
          toast(`${rec.number} saved offline`, { type: 'success' });
          await onDataChanged();
          await renderInvoicesView(container, { onDataChanged });
        });
      }
    });
  };

  const openPaymentModal = (inv) => {
    const totals = calculateInvoiceTotals(inv);
    const paidSoFar = (inv.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const balance = Math.max(0, totals.total - paidSoFar);
    openModal({
      title: `Record Offline Payment — ${inv.number}`,
      size: 'sm',
      bodyHtml: `
        <p class="po-modal-copy" style="margin-bottom:12px">
          This records a manual ledger entry (e.g. check, cash, or external bank receipt). No card charge is processed.
        </p>
        <form id="payForm" class="po-form-grid">
          <div class="po-field full">
            <label for="pf-amount">Amount (${escapeHtml(currency)}) — Balance: ${escapeHtml(formatCurrency(balance, currency, locale))}</label>
            <input id="pf-amount" type="number" step="0.01" min="0.01" value="${balance.toFixed(2)}" required />
          </div>
          <div class="po-field full">
            <label for="pf-method">Method</label>
            <select id="pf-method">
              <option>Check</option><option>Cash</option><option>Bank Transfer</option><option>External Card Terminal</option>
            </select>
          </div>
          <div class="po-field full">
            <label for="pf-ref">Reference / receipt #</label>
            <input id="pf-ref" placeholder="e.g. CHK-4420" />
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="po-btn ghost" data-modal-close="cancel">Cancel</button>
        <button type="submit" form="payForm" class="po-btn primary">Record Ledger Entry</button>
      `,
      onMount: (modal, close) => {
        modal.querySelector('#payForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const amount = Number(modal.querySelector('#pf-amount').value);
          if (!Number.isFinite(amount) || amount <= 0) return;
          inv.payments = [...(inv.payments || []), {
            id: uuid(),
            amount,
            method: modal.querySelector('#pf-method').value,
            reference: modal.querySelector('#pf-ref').value.trim(),
            recordedAt: Date.now()
          }];
          const newPaid = inv.payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
          inv.status = newPaid >= totals.total - 0.01 ? 'paid' : 'partial';
          inv.updatedAt = Date.now();
          await putInvoice(inv);
          await logActivity({ type: 'billing', entityType: 'invoice', entityId: inv.id, message: `Recorded offline payment of ${formatCurrency(amount, currency, locale)} on ${inv.number}` });
          close();
          toast('Offline payment recorded', { type: 'success' });
          await onDataChanged();
          await renderInvoicesView(container, { onDataChanged });
        });
      }
    });
  };

  container.querySelector('#invNewBtn')?.addEventListener('click', () => openEditor(null, 'invoice'));
  container.querySelector('#estNewBtn')?.addEventListener('click', () => openEditor(null, 'estimate'));
  container.querySelector('#invExportCsv')?.addEventListener('click', () => {
    const csv = toCsv([
      { label: 'Number', key: 'number' },
      { label: 'Type', key: 'docType' },
      { label: 'Customer', key: 'customerName' },
      { label: 'Status', key: 'status' },
      { label: 'Due Date', value: (r) => formatDate(r.dueDate) },
      { label: 'Total', value: (r) => calculateInvoiceTotals(r).total.toFixed(2) },
      { label: 'Paid', value: (r) => (r.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0).toFixed(2) }
    ], filtered);
    downloadFile(csv, 'pocketoffline-invoices.csv', 'text/csv;charset=utf-8');
    toast('CSV exported', { type: 'success' });
  });
  container.querySelectorAll('[data-ftype]').forEach((b) => {
    b.addEventListener('click', () => {
      filterType = b.dataset.ftype;
      renderInvoicesView(container, { onDataChanged });
    });
  });
  container.querySelectorAll('[data-convert-est]').forEach((b) => {
    b.addEventListener('click', async () => {
      const est = invoices.find((x) => x.id === b.dataset.convertEst);
      if (!est || est.convertedInvoiceId) return;
      const now = Date.now();
      const newInv = {
        id: uuid(),
        number: `INV-${Math.floor(1000 + Math.random() * 8999)}`,
        docType: 'invoice',
        jobId: est.jobId || null,
        customerId: est.customerId || null,
        customerName: est.customerName || '',
        sourceEstimateId: est.id,
        status: 'unpaid',
        dueDate: now + 14 * 86_400_000,
        taxRate: est.taxRate || 0,
        discountType: est.discountType || 'amount',
        discountValue: est.discountValue || 0,
        items: (est.items || []).map((i) => ({ ...i, id: uuid() })),
        payments: [],
        notes: est.notes ? `Converted from ${est.number}. ${est.notes}` : `Converted from ${est.number}.`,
        createdAt: now,
        updatedAt: now
      };
      await putInvoice(newInv);
      await putInvoice({ ...est, status: 'approved', convertedInvoiceId: newInv.id, updatedAt: now });
      await logActivity({
        type: 'billing',
        entityType: 'invoice',
        entityId: newInv.id,
        message: `Converted estimate ${est.number} to invoice ${newInv.number}`
      });
      toast(`Created invoice ${newInv.number} from ${est.number}`, { type: 'success' });
      await onDataChanged();
      await renderInvoicesView(container, { onDataChanged });
    });
  });

  container.querySelectorAll('[data-edit-inv]').forEach((b) => {
    b.addEventListener('click', () => {
      const inv = invoices.find((x) => x.id === b.dataset.editInv);
      if (inv) openEditor(inv, inv.docType);
    });
  });
  container.querySelectorAll('[data-pay-inv]').forEach((b) => {
    b.addEventListener('click', () => {
      const inv = invoices.find((x) => x.id === b.dataset.payInv);
      if (inv) openPaymentModal(inv);
    });
  });
  container.querySelectorAll('[data-print-inv]').forEach((b) => {
    b.addEventListener('click', () => {
      const inv = invoices.find((x) => x.id === b.dataset.printInv);
      if (!inv) return;
      const calc = calculateInvoiceTotals(inv);
      openPrintableReport({
        title: `${inv.docType === 'estimate' ? 'Estimate' : 'Invoice'} ${inv.number}`,
        bodyHtml: `
          <div class="po-print-grid">
            <div><strong>Bill To:</strong> ${escapeHtml(inv.customerName)}</div>
            <div><strong>Status:</strong> ${escapeHtml(inv.status)}</div>
            <div><strong>Due Date:</strong> ${escapeHtml(formatDate(inv.dueDate))}</div>
            <div><strong>Currency:</strong> ${escapeHtml(currency)}</div>
          </div>
          <table class="po-print-table">
            <thead><tr><th>Description</th><th>Qty</th><th>Unit Price</th><th>Amount</th></tr></thead>
            <tbody>
              ${(inv.items || []).map((i) => `
                <tr>
                  <td>${escapeHtml(i.description)}</td>
                  <td>${escapeHtml(i.qty)}</td>
                  <td>${escapeHtml(formatCurrency(i.unitPrice, currency, locale))}</td>
                  <td>${escapeHtml(formatCurrency((Number(i.qty) || 0) * (Number(i.unitPrice) || 0), currency, locale))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div class="po-print-totals">
            <div>Subtotal: ${escapeHtml(formatCurrency(calc.subtotal, currency, locale))}</div>
            <div>Discount: -${escapeHtml(formatCurrency(calc.discount, currency, locale))}</div>
            <div>Tax (${escapeHtml(inv.taxRate)}%): ${escapeHtml(formatCurrency(calc.tax, currency, locale))}</div>
            <div><strong>Total: ${escapeHtml(formatCurrency(calc.total, currency, locale))}</strong></div>
          </div>
          ${inv.notes ? `<p style="margin-top:16px"><strong>Notes:</strong> ${escapeHtml(inv.notes)}</p>` : ''}
        `
      });
    });
  });

  if (createForJobId) {
    const job = jobs.find((j) => j.id === createForJobId);
    if (job) openEditor(null, 'invoice', job);
  }
}
