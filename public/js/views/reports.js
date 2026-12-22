/**
 * PocketOffline — Reports & Analytics View
 * Daily, Weekly, and Monthly reporting with CSV & printable PDF export.
 */

import { getAllJobs, getAllInvoices, getAllTechnicians } from '../db.js';
import { appState, can, openPrintableReport, toast } from '../store.js';
import { renderBarChart, renderHorizontalBars } from '../charts.js';
import { escapeHtml, formatCurrency, formatDate, calculateInvoiceTotals, toCsv, downloadFile } from '../utils.js';

let period = 'monthly'; // daily | weekly | monthly

export async function renderReportsView(container) {
  const [jobs, invoices, technicians] = await Promise.all([
    getAllJobs(),
    getAllInvoices(),
    getAllTechnicians()
  ]);

  const now = Date.now();
  const windowMs = period === 'daily' ? 86_400_000 : period === 'weekly' ? 7 * 86_400_000 : 30 * 86_400_000;
  const cutoff = now - windowMs;

  const periodJobs = jobs.filter((j) => !j.archived && (j.updatedAt || j.createdAt || 0) >= cutoff);
  const completedJobs = periodJobs.filter((j) => j.status === 'complete');
  const periodInvoices = invoices.filter((i) => i.docType !== 'estimate' && (i.createdAt || 0) >= cutoff);
  const revenue = periodInvoices.reduce((s, i) => s + calculateInvoiceTotals(i).total, 0);
  const collected = periodInvoices.reduce((s, i) => s + (i.payments || []).reduce((ps, p) => ps + (Number(p.amount) || 0), 0), 0);
  const totalHours = periodJobs.reduce((s, j) => s + (Number(j.form?.hours) || 0), 0);

  const { currency, locale } = appState.settings;
  const techPerf = technicians.map((t) => {
    const tJobs = periodJobs.filter((j) => j.assignedTo === t.id);
    const done = tJobs.filter((j) => j.status === 'complete').length;
    const hrs = tJobs.reduce((s, j) => s + (Number(j.form?.hours) || 0), 0);
    return { id: t.id, name: t.name, role: t.role, assigned: tJobs.length, done, hours: hrs };
  });

  const completionPct = periodJobs.length ? Math.round((completedJobs.length / periodJobs.length) * 100) : 0;

  container.innerHTML = `
    <div class="po-page-head">
      <div>
        <h1 class="po-page-title">Reports & Analytics</h1>
        <p class="po-page-sub">Operational performance computed directly from local records</p>
      </div>
      <div class="po-page-actions">
        ${can('exportData') ? '<button type="button" class="po-btn ghost" id="repCsvBtn">Export Jobs CSV</button>' : ''}
        <button type="button" class="po-btn primary" id="repPrintBtn">Print / Save PDF</button>
      </div>
    </div>

    <div class="po-segmented" role="tablist" aria-label="Report period">
      ${[['daily', 'Last 24 Hours'], ['weekly', 'Last 7 Days'], ['monthly', 'Last 30 Days']].map(([k, lbl]) => `
        <button type="button" class="po-seg-btn ${period === k ? 'active' : ''}" data-period="${k}">${lbl}</button>
      `).join('')}
    </div>

    <div class="po-kpi-grid">
      <div class="po-kpi-card">
        <span class="po-kpi-label">Jobs Touched</span>
        <span class="po-kpi-value tabular">${periodJobs.length}</span>
        <span class="po-kpi-meta">${completedJobs.length} completed (${completionPct}%)</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Field Hours</span>
        <span class="po-kpi-value tabular">${totalHours.toFixed(1)}</span>
        <span class="po-kpi-meta">Logged on job forms</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Invoiced</span>
        <span class="po-kpi-value tabular">${escapeHtml(formatCurrency(revenue, currency, locale))}</span>
        <span class="po-kpi-meta">${periodInvoices.length} invoices</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Collected</span>
        <span class="po-kpi-value tabular">${escapeHtml(formatCurrency(collected, currency, locale))}</span>
        <span class="po-kpi-meta">Recorded ledger entries</span>
      </div>
    </div>

    <div class="po-grid-2">
      <section class="po-panel">
        <h2>Job Volume by Status</h2>
        ${renderBarChart([
          { label: 'Open', value: periodJobs.filter((j) => j.status === 'open').length, color: 'var(--po-gold)' },
          { label: 'In Prog.', value: periodJobs.filter((j) => j.status === 'in_progress').length, color: 'var(--po-blue)' },
          { label: 'Complete', value: completedJobs.length, color: 'var(--po-success)' },
          { label: 'Cancelled', value: periodJobs.filter((j) => j.status === 'cancelled').length, color: 'var(--po-muted)' }
        ])}
      </section>

      <section class="po-panel">
        <h2>Technician Hours</h2>
        ${renderHorizontalBars(techPerf.map((t) => ({
          label: t.name,
          value: Number(t.hours.toFixed(1)),
          sub: `${t.done}/${t.assigned} done`,
          color: 'var(--po-gold)'
        })), { formatValue: (v) => `${v} h` })}
      </section>
    </div>

    <section class="po-panel">
      <h2>Technician Performance Table</h2>
      <div class="po-table-wrap">
        <table class="po-table">
          <thead>
            <tr>
              <th>Technician</th>
              <th>Role</th>
              <th class="text-right">Assigned</th>
              <th class="text-right">Completed</th>
              <th class="text-right">Completion Rate</th>
              <th class="text-right">Hours</th>
            </tr>
          </thead>
          <tbody>
            ${techPerf.map((t) => `
              <tr>
                <td><strong>${escapeHtml(t.name)}</strong></td>
                <td class="capitalize">${escapeHtml(t.role)}</td>
                <td class="text-right tabular">${t.assigned}</td>
                <td class="text-right tabular">${t.done}</td>
                <td class="text-right tabular">${t.assigned ? Math.round((t.done / t.assigned) * 100) : 0}%</td>
                <td class="text-right tabular">${t.hours.toFixed(1)}</td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="po-chart-empty">No technicians configured.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;

  container.querySelectorAll('[data-period]').forEach((b) => {
    b.addEventListener('click', () => {
      period = b.dataset.period;
      renderReportsView(container);
    });
  });

  container.querySelector('#repCsvBtn')?.addEventListener('click', () => {
    const csv = toCsv([
      { label: 'ID', key: 'id' },
      { label: 'Title', key: 'title' },
      { label: 'Client', key: 'client' },
      { label: 'Status', key: 'status' },
      { label: 'Priority', key: 'priority' },
      { label: 'Sync Status', key: 'syncStatus' },
      { label: 'Hours', value: (j) => j.form?.hours || '' },
      { label: 'Due Date', value: (j) => formatDate(j.dueDate) },
      { label: 'Updated', value: (j) => formatDate(j.updatedAt) }
    ], periodJobs);
    downloadFile(csv, `pocketoffline-report-${period}.csv`, 'text/csv;charset=utf-8');
    toast('Report CSV exported', { type: 'success' });
  });

  container.querySelector('#repPrintBtn').addEventListener('click', () => {
    openPrintableReport({
      title: `Operations Report (${period})`,
      bodyHtml: `
        <div class="po-print-grid">
          <div><strong>Jobs Touched:</strong> ${periodJobs.length}</div>
          <div><strong>Completed:</strong> ${completedJobs.length} (${completionPct}%)</div>
          <div><strong>Hours Logged:</strong> ${totalHours.toFixed(1)}</div>
          <div><strong>Invoiced:</strong> ${escapeHtml(formatCurrency(revenue, currency, locale))}</div>
        </div>
        <h2>Technician Summary</h2>
        <table class="po-print-table">
          <thead><tr><th>Technician</th><th>Assigned</th><th>Completed</th><th>Hours</th></tr></thead>
          <tbody>
            ${techPerf.map((t) => `<tr><td>${escapeHtml(t.name)}</td><td>${t.assigned}</td><td>${t.done}</td><td>${t.hours.toFixed(1)}</td></tr>`).join('')}
          </tbody>
        </table>
      `
    });
  });
}
