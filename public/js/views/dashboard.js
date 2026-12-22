/**
 * PocketOffline — Dashboard View
 * Live KPIs, status/revenue SVG charts, technician completion, overdue alerts & recent activity.
 */

import { getAllJobs, getAllCustomers, getAllTechnicians, getAllInvoices, getRecentActivity } from '../db.js';
import { getOutboxSummary } from '../sync.js';
import { appState, navigate, toast } from '../store.js';
import { seedDemoData } from '../seed.js';
import { renderDonutChart, renderBarChart, renderHorizontalBars } from '../charts.js';
import { renderDynastyFooter } from '../brand.js';
import { escapeHtml, formatCurrency, formatRelative, isJobOverdue, calculateInvoiceTotals } from '../utils.js';

export async function renderDashboardView(container, { onNewJob, onDataChanged }) {
  const [jobs, customers, technicians, invoices, activity, outbox] = await Promise.all([
    getAllJobs(),
    getAllCustomers(),
    getAllTechnicians(),
    getAllInvoices(),
    getRecentActivity(10),
    getOutboxSummary()
  ]);

  const activeJobs = jobs.filter((j) => !j.archived);
  const openCount = activeJobs.filter((j) => j.status === 'open').length;
  const inProgressCount = activeJobs.filter((j) => j.status === 'in_progress').length;
  const completeCount = activeJobs.filter((j) => j.status === 'complete').length;
  const overdueJobs = activeJobs.filter(isJobOverdue);
  const queuedCount = outbox.pending + outbox.failed + outbox.conflict;

  const { currency, locale } = appState.settings;
  let paidRevenue = 0;
  let outstandingRevenue = 0;
  for (const inv of invoices) {
    if (inv.docType === 'estimate') continue;
    const totals = calculateInvoiceTotals(inv);
    const paid = (inv.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    paidRevenue += paid;
    outstandingRevenue += Math.max(0, totals.total - paid);
  }

  // Monthly / recent 6-bucket revenue bar chart from real invoice records
  const now = new Date();
  const buckets = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    buckets.push({
      key,
      label: d.toLocaleDateString(undefined, { month: 'short' }),
      value: 0
    });
  }
  for (const inv of invoices) {
    if (inv.docType === 'estimate') continue;
    const d = new Date(inv.createdAt || Date.now());
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const bucket = buckets.find((b) => b.key === key);
    if (bucket) {
      bucket.value += calculateInvoiceTotals(inv).total;
    }
  }

  const techBars = technicians.map((t) => {
    const assigned = activeJobs.filter((j) => j.assignedTo === t.id);
    const done = assigned.filter((j) => j.status === 'complete').length;
    return {
      label: t.name,
      value: done,
      sub: `${done}/${assigned.length} jobs`,
      color: done > 0 ? 'var(--po-gold)' : 'var(--po-blue)'
    };
  });

  const isEmpty = activeJobs.length === 0;

  container.innerHTML = `
    <div class="po-page-head">
      <div>
        <div class="cd-eyebrow">Cloud Dynasty · Field Operations</div>
        <h1 class="po-page-title">Pocket<em>Offline</em></h1>
        <p class="po-page-sub">Offline-first work orders that never wait for signal — built beyond boundaries.</p>
      </div>
      <div class="po-page-actions">
        ${isEmpty ? '<button type="button" class="po-btn ghost" id="dashSeedBtn">Load Demo Workspace</button>' : ''}
        <button type="button" class="po-btn primary" id="dashNewJobBtn">New Work Order</button>
      </div>
    </div>

    ${queuedCount > 0 ? `
      <div class="po-alert-strip">
        <div class="po-alert-copy">
          <strong>${queuedCount} sync item${queuedCount === 1 ? '' : 's'} require attention</strong>
          <span>${outbox.pending} pending · ${outbox.failed} failed · ${outbox.conflict} conflicts</span>
        </div>
        <button type="button" class="po-btn ghost sm" id="dashOpenSync">Open Sync Queue</button>
      </div>
    ` : ''}

    <div class="po-kpi-grid">
      <div class="po-kpi-card">
        <span class="po-kpi-label">Active Work Orders</span>
        <span class="po-kpi-value tabular">${openCount + inProgressCount}</span>
        <span class="po-kpi-meta">${openCount} open · ${inProgressCount} in progress</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Overdue</span>
        <span class="po-kpi-value tabular ${overdueJobs.length > 0 ? 'text-danger' : ''}">${overdueJobs.length}</span>
        <span class="po-kpi-meta">${overdueJobs.length ? 'Needs immediate dispatch' : 'All jobs on schedule'}</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Completed</span>
        <span class="po-kpi-value tabular">${completeCount}</span>
        <span class="po-kpi-meta">${customers.length} customers · ${technicians.length} techs</span>
      </div>
      <div class="po-kpi-card">
        <span class="po-kpi-label">Ledger Collected</span>
        <span class="po-kpi-value tabular">${escapeHtml(formatCurrency(paidRevenue, currency, locale))}</span>
        <span class="po-kpi-meta">${escapeHtml(formatCurrency(outstandingRevenue, currency, locale))} outstanding</span>
      </div>
    </div>

    ${isEmpty ? `
      <div class="po-empty-panel">
        <h2>Your workspace is ready</h2>
        <p>Create your first offline work order, or load realistic demo customers, technicians, work orders, and invoices to explore every workflow.</p>
        <div class="po-empty-actions">
          <button type="button" class="po-btn primary" id="emptyNewJobBtn">Create Work Order</button>
          <button type="button" class="po-btn ghost" id="emptySeedBtn">Load Demo Data</button>
        </div>
      </div>
    ` : `
      <div class="po-grid-2">
        <section class="po-panel">
          <div class="po-panel-head">
            <h2>Job Status Distribution</h2>
            <button type="button" class="po-link-btn" data-nav="jobs">View all jobs</button>
          </div>
          ${renderDonutChart([
            { label: 'Open', value: openCount, color: 'var(--cd-gold)' },
            { label: 'In Progress', value: inProgressCount, color: 'var(--cd-blue)' },
            { label: 'Overdue', value: overdueJobs.length, color: 'var(--po-danger)' },
            { label: 'Complete', value: completeCount, color: 'var(--cd-violet)' }
          ], { centerValue: String(activeJobs.length), centerLabel: 'Jobs' })}
        </section>

        <section class="po-panel">
          <div class="po-panel-head">
            <h2>Invoiced Total (6 Months)</h2>
            <button type="button" class="po-link-btn" data-nav="invoices">Billing</button>
          </div>
          ${renderBarChart(buckets, {
            formatValue: (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v))
          })}
        </section>
      </div>

      <div class="po-grid-2">
        <section class="po-panel">
          <div class="po-panel-head">
            <h2>Technician Completion</h2>
            <button type="button" class="po-link-btn" data-nav="technicians">Team</button>
          </div>
          ${renderHorizontalBars(techBars)}
        </section>

        <section class="po-panel">
          <div class="po-panel-head">
            <h2>Recent Activity</h2>
            <button type="button" class="po-link-btn" data-nav="sync">Sync log</button>
          </div>
          ${activity.length ? `
            <ul class="po-list-clean">
              ${activity.map((a) => `
                <li class="po-list-row">
                  <div class="po-list-main">
                    <span class="po-list-title">${escapeHtml(a.message)}</span>
                    <span class="po-list-meta">${escapeHtml(a.actor || 'Local')} · ${escapeHtml(formatRelative(a.createdAt))}</span>
                  </div>
                </li>
              `).join('')}
            </ul>
          ` : '<div class="po-chart-empty">No recorded activity yet.</div>'}
        </section>
      </div>

      ${overdueJobs.length ? `
        <section class="po-panel">
          <div class="po-panel-head">
            <h2>Overdue Attention List</h2>
            <span class="po-meta-inline text-danger">${overdueJobs.length} overdue</span>
          </div>
          <div class="po-table-wrap">
            <table class="po-table">
              <thead>
                <tr>
                  <th>Work Order</th>
                  <th>Customer</th>
                  <th>Priority</th>
                  <th>Due</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${overdueJobs.map((j) => `
                  <tr>
                    <td><strong>${escapeHtml(j.title)}</strong></td>
                    <td>${escapeHtml(j.client || '—')}</td>
                    <td class="capitalize">${escapeHtml(j.priority || 'normal')}</td>
                    <td class="tabular text-danger">${escapeHtml(formatRelative(j.dueDate))}</td>
                    <td class="text-right"><button type="button" class="po-link-btn" data-open-job="${escapeHtml(j.id)}">Open</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      ` : ''}
    `}

    <section class="cd-light-realm cd-dash-realm" aria-label="The Light Realm">
      <div class="cd-light-realm-inner">
        <div class="cd-light-kicker">A Different Dimension · 05</div>
        <h2 class="cd-light-title">
          Not everything extraordinary lives in darkness.<br/>
          <em>Some things are born in light.</em>
        </h2>
        <p class="cd-light-copy">A space dedicated to clarity, imagination and the limitless possibilities of creation.</p>
        <div class="cd-light-actions">
          <button type="button" class="cd-light-btn" data-nav="dynasty">Discover the Vision ↗</button>
        </div>
      </div>
    </section>

    ${renderDynastyFooter()}
  `;

  const triggerSeed = async () => {
    await seedDemoData();
    toast('Demo workspace loaded', { type: 'success' });
    await onDataChanged();
  };

  container.querySelector('#dashNewJobBtn')?.addEventListener('click', onNewJob);
  container.querySelector('#emptyNewJobBtn')?.addEventListener('click', onNewJob);
  container.querySelector('#dashSeedBtn')?.addEventListener('click', triggerSeed);
  container.querySelector('#emptySeedBtn')?.addEventListener('click', triggerSeed);
  container.querySelector('#dashOpenSync')?.addEventListener('click', () => navigate('sync'));
  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
  container.querySelectorAll('[data-open-job]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('job-detail', { jobId: btn.dataset.openJob }));
  });
}
