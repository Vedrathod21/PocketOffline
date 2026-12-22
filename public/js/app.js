/**
 * PocketOffline — Main Application Shell & Router
 * Cloud Dynasty · Offline-First Field Service Management Platform
 */

import {
  getAllJobs, getAllCustomers, getAllTechnicians, getAllInvoices,
  getAllNotifications, markNotificationRead, markAllNotificationsRead, clearNotifications
} from './db.js';
import { processOutbox, watchOnline, getOutboxSummary, getBackendSyncStatus } from './sync.js';
import {
  appState, loadSettings, saveSettings, toast, openModal, setNavHandler, refreshNotificationBadge, notifyUser
} from './store.js';
import { renderDashboardView } from './views/dashboard.js';
import { renderDynastyView } from './views/dynasty.js';
import { renderJobsView, renderJobDetailView, openJobEditorModal } from './views/jobs.js';
import { renderCustomersView } from './views/customers.js';
import { renderTechniciansView } from './views/technicians.js';
import { renderInvoicesView } from './views/invoices.js';
import { renderReportsView } from './views/reports.js';
import { renderSyncCenterView } from './views/sync-center.js';
import { renderSettingsView } from './views/settings.js';
import { escapeHtml, formatRelative, isJobOverdue } from './utils.js';

const ROUTE_TITLES = {
  dashboard: 'PocketOffline',
  jobs: 'Work Orders',
  'job-detail': 'Work Order Detail',
  customers: 'Customers',
  technicians: 'Technicians',
  invoices: 'Billing & Estimates',
  reports: 'Reports & Analytics',
  sync: 'Sync Queue',
  dynasty: 'Cloud Dynasty',
  settings: 'Settings'
};

// ---------- PWA Install Controller ----------
let deferredInstallPrompt = null;
const isIOSDevice = () => /iphone|ipad|ipod/i.test(navigator.userAgent || '');
const isStandaloneMode = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const pwaInstall = {
  canPrompt: () => Boolean(deferredInstallPrompt),
  isIOS: isIOSDevice,
  isStandalone: isStandaloneMode,
  promptInstall: async () => {
    if (!deferredInstallPrompt) return false;
    await deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      deferredInstallPrompt = null;
      updateInstallButton();
      toast('PocketOffline installed', { type: 'success' });
      return true;
    }
    return false;
  }
};

function updateInstallButton() {
  const btn = document.getElementById('btnInstallPwa');
  if (!btn) return;
  if (isStandaloneMode()) {
    btn.hidden = true;
    return;
  }
  if (deferredInstallPrompt) {
    btn.hidden = false;
    btn.textContent = 'Install App';
  } else if (isIOSDevice()) {
    btn.hidden = false;
    btn.textContent = 'Install';
  } else {
    btn.hidden = true;
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  updateInstallButton();
});
window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  updateInstallButton();
  toast('Installed for offline use', { type: 'success' });
});

// ---------- Network & Sync UI ----------
async function refreshGlobalIndicators() {
  const summary = await getOutboxSummary();
  appState.syncSummary = summary;
  const attn = summary.pending + summary.failed + summary.conflict;

  const sideSyncBadge = document.getElementById('sideSyncBadge');
  if (sideSyncBadge) {
    sideSyncBadge.textContent = attn > 0 ? String(attn) : '';
    sideSyncBadge.hidden = attn === 0;
  }

  const netLabel = document.getElementById('netLabel');
  const netDot = document.getElementById('netDot');
  const offlineBanner = document.getElementById('offlineBanner');
  if (netDot) netDot.className = `po-conn-dot ${appState.isOnline ? 'online' : 'offline'}`;
  if (netLabel) netLabel.textContent = appState.isOnline ? 'Online' : 'Offline';
  if (offlineBanner) offlineBanner.hidden = appState.isOnline;

  const themeBtn = document.getElementById('btnThemeToggle');
  if (themeBtn) {
    const isLight = appState.settings.theme === 'light';
    themeBtn.setAttribute('aria-label', isLight ? 'Switch to dark theme' : 'Switch to light theme');
    themeBtn.title = isLight ? 'Dark theme' : 'Light theme';
  }

  await refreshNotificationBadge();
}

async function checkOverdueReminders() {
  if (!appState.settings.notifyReminders) return;
  const jobs = await getAllJobs();
  const overdue = jobs.filter(isJobOverdue);
  if (overdue.length > 0) {
    const existing = await getAllNotifications();
    const recentlyAlerted = existing.some(
      (n) => n.entityType === 'overdue_check' && Date.now() - n.createdAt < 3_600_000 * 6
    );
    if (!recentlyAlerted) {
      await notifyUser({
        title: `${overdue.length} overdue work order${overdue.length === 1 ? '' : 's'}`,
        body: overdue.slice(0, 2).map((j) => j.title).join(', '),
        level: 'warning',
        entityType: 'overdue_check'
      });
    }
  }
}

// ---------- Notifications Drawer ----------
async function openNotificationsModal() {
  const list = await getAllNotifications();
  openModal({
    title: 'Notifications',
    size: 'sm',
    bodyHtml: list.length
      ? `
        <ul class="po-list-clean">
          ${list.map((n) => `
            <li class="po-list-row ${n.read ? 'is-read' : ''}" data-nid="${escapeHtml(n.id)}">
              <div class="po-list-main">
                <span class="po-list-title">${escapeHtml(n.title)}</span>
                ${n.body ? `<span class="po-list-meta">${escapeHtml(n.body)}</span>` : ''}
                <span class="po-list-meta tabular">${escapeHtml(formatRelative(n.createdAt))}</span>
              </div>
              ${!n.read ? `<button type="button" class="po-link-btn" data-mark-read="${escapeHtml(n.id)}">Read</button>` : ''}
            </li>
          `).join('')}
        </ul>
      `
      : '<div class="po-chart-empty">You are all caught up.</div>',
    footerHtml: list.length
      ? '<button type="button" class="po-btn ghost sm" id="notifClearAll">Clear All</button><button type="button" class="po-btn primary sm" id="notifReadAll">Mark All Read</button>'
      : '',
    onMount: (modal, close) => {
      modal.querySelectorAll('[data-mark-read]').forEach((b) => {
        b.addEventListener('click', async () => {
          await markNotificationRead(b.dataset.markRead);
          await refreshNotificationBadge();
          openNotificationsModal();
        });
      });
      modal.querySelector('#notifReadAll')?.addEventListener('click', async () => {
        await markAllNotificationsRead();
        await refreshNotificationBadge();
        close();
      });
      modal.querySelector('#notifClearAll')?.addEventListener('click', async () => {
        await clearNotifications();
        await refreshNotificationBadge();
        close();
      });
    }
  });
}

// ---------- Mobile More Menu ----------
function openMoreMenuModal() {
  openModal({
    title: 'More Sections',
    size: 'sm',
    bodyHtml: `
      <div class="po-more-grid">
        ${[
          ['technicians', 'Technicians', 'Team profiles, roles & hours'],
          ['reports', 'Reports', 'Analytics, CSV & printable PDFs'],
          ['sync', 'Sync Queue', 'Outbox, retries, quota & backups'],
          ['dynasty', 'Dynasty Brand', 'Seven pillars, palette & typography'],
          ['settings', 'Settings', 'Theme, business profile & consent']
        ].map(([route, label, desc]) => `
          <button type="button" class="po-more-item" data-more-nav="${route}">
            <strong>${label}</strong>
            <span>${desc}</span>
          </button>
        `).join('')}
      </div>
    `,
    onMount: (modal, close) => {
      modal.querySelectorAll('[data-more-nav]').forEach((b) => {
        b.addEventListener('click', () => {
          close();
          navigate(b.dataset.moreNav);
        });
      });
    }
  });
}

// ---------- Router ----------
async function navigate(route, params = {}) {
  appState.route = route;
  if (params.jobId) {
    appState.selectedJobId = params.jobId;
    appState.jobTab = params.tab || 'overview';
  }
  const titleEl = document.getElementById('topbarTitle');
  if (titleEl) titleEl.textContent = ROUTE_TITLES[route] || 'PocketOffline';

  document.querySelectorAll('[data-route]').forEach((el) => {
    const active = el.dataset.route === route || (route === 'job-detail' && el.dataset.route === 'jobs');
    el.classList.toggle('active', active);
    if (active) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });

  const viewRoot = document.getElementById('viewRoot');
  if (!viewRoot) return;
  const ctx = {
    onDataChanged: refreshGlobalIndicators,
    pwaInstall,
    createForJobId: params.createForJobId || null,
    onNewJob: () => openJobEditorModal(null, {
      onSaved: async (created) => {
        await refreshGlobalIndicators();
        navigate('job-detail', { jobId: created.id });
      }
    })
  };

  try {
    if (route === 'dashboard') await renderDashboardView(viewRoot, ctx);
    else if (route === 'jobs') await renderJobsView(viewRoot, ctx);
    else if (route === 'job-detail') await renderJobDetailView(viewRoot, appState.selectedJobId, ctx);
    else if (route === 'customers') await renderCustomersView(viewRoot, ctx);
    else if (route === 'technicians') await renderTechniciansView(viewRoot, ctx);
    else if (route === 'invoices') await renderInvoicesView(viewRoot, ctx);
    else if (route === 'reports') await renderReportsView(viewRoot, ctx);
    else if (route === 'sync') await renderSyncCenterView(viewRoot, ctx);
    else if (route === 'dynasty') await renderDynastyView(viewRoot, ctx);
    else if (route === 'settings') await renderSettingsView(viewRoot, ctx);
    else await renderDashboardView(viewRoot, ctx);
  } catch (err) {
    console.error('[router] render error:', err);
    viewRoot.innerHTML = `
      <div class="po-empty-panel">
        <h2>Unable to load this view</h2>
        <p>${escapeHtml(err?.message || 'An unexpected local storage error occurred.')}</p>
        <button type="button" class="po-btn primary" id="retryViewBtn">Return to PocketOffline</button>
      </div>
    `;
    viewRoot.querySelector('#retryViewBtn')?.addEventListener('click', () => navigate('dashboard'));
  }

  window.scrollTo({ top: 0, behavior: 'auto' });
  await refreshGlobalIndicators();
}

setNavHandler(navigate);

// ---------- Global Quick Search ----------
async function openGlobalSearchModal() {
  const [jobs, customers, technicians, invoices] = await Promise.all([
    getAllJobs(), getAllCustomers(), getAllTechnicians(), getAllInvoices()
  ]);

  openModal({
    title: 'Search Workspace',
    size: 'md',
    bodyHtml: `
      <input type="search" id="gsInput" class="po-input" placeholder="Search jobs, customers, technicians, invoices…" autocomplete="off" />
      <div id="gsResults" style="margin-top:14px"></div>
    `,
    onMount: (modal, close) => {
      const input = modal.querySelector('#gsInput');
      const results = modal.querySelector('#gsResults');

      const render = (q) => {
        const needle = q.trim().toLowerCase();
        const items = [];
        for (const j of jobs) {
          if (!needle || `${j.title} ${j.client} ${j.address}`.toLowerCase().includes(needle)) {
            items.push({ kind: 'Work Order', title: j.title, meta: `${j.client || ''} · ${j.status}`, action: () => navigate('job-detail', { jobId: j.id }) });
          }
        }
        for (const c of customers) {
          if (!needle || `${c.name} ${c.contactName || ''} ${c.email || ''}`.toLowerCase().includes(needle)) {
            items.push({ kind: 'Customer', title: c.name, meta: c.contactName || c.email || 'CRM Profile', action: () => navigate('customers') });
          }
        }
        for (const t of technicians) {
          if (!needle || `${t.name} ${t.specialty || ''} ${t.role}`.toLowerCase().includes(needle)) {
            items.push({ kind: 'Technician', title: t.name, meta: `${t.role} · ${t.specialty || 'Field'}`, action: () => navigate('technicians') });
          }
        }
        for (const inv of invoices) {
          if (!needle || `${inv.number} ${inv.customerName || ''} ${inv.docType}`.toLowerCase().includes(needle)) {
            items.push({ kind: inv.docType === 'estimate' ? 'Estimate' : 'Invoice', title: inv.number, meta: `${inv.customerName || ''} · ${inv.status}`, action: () => navigate('invoices') });
          }
        }

        const shown = items.slice(0, 14);
        results.innerHTML = shown.length
          ? `<ul class="po-list-clean">${shown.map((it, idx) => `
              <li class="po-list-row">
                <div class="po-list-main">
                  <span class="po-list-title">${escapeHtml(it.title)}</span>
                  <span class="po-list-meta">${escapeHtml(it.kind)} · ${escapeHtml(it.meta)}</span>
                </div>
                <button type="button" class="po-link-btn" data-gs-idx="${idx}">Open</button>
              </li>
            `).join('')}</ul>`
          : '<div class="po-chart-empty">No matching local records found.</div>';

        results.querySelectorAll('[data-gs-idx]').forEach((b) => {
          b.addEventListener('click', () => {
            close();
            shown[Number(b.dataset.gsIdx)].action();
          });
        });
      };

      render('');
      input.addEventListener('input', () => render(input.value));
      setTimeout(() => input.focus(), 40);
    }
  });
}

// ---------- Wire Global Controls ----------
function wireShellEvents() {
  document.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  document.getElementById('btnGlobalSearch')?.addEventListener('click', openGlobalSearchModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) && !document.body.classList.contains('modal-open')) {
      e.preventDefault();
      openGlobalSearchModal();
    }
  });

  document.getElementById('btnMobileMore')?.addEventListener('click', openMoreMenuModal);
  document.getElementById('btnHeaderNew')?.addEventListener('click', () => {
    openJobEditorModal(null, {
      onSaved: async (created) => {
        await refreshGlobalIndicators();
        navigate('job-detail', { jobId: created.id });
      }
    });
  });

  document.getElementById('btnThemeToggle')?.addEventListener('click', async () => {
    const next = appState.settings.theme === 'light' ? 'dark' : 'light';
    await saveSettings({ theme: next });
    await refreshGlobalIndicators();
  });

  document.getElementById('btnNotifications')?.addEventListener('click', openNotificationsModal);

  document.getElementById('btnInstallPwa')?.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      await pwaInstall.promptInstall();
    } else if (isIOSDevice()) {
      openModal({
        title: 'Install on iPhone / iPad',
        size: 'sm',
        bodyHtml: '<p class="po-modal-copy">Tap the <strong>Share</strong> button in Safari, then choose <strong>Add to Home Screen</strong> to launch PocketOffline offline.</p>'
      });
    }
  });

  // Listen for Service Worker background sync triggers
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', async (ev) => {
      if (ev.data?.type === 'SYNC_OUTBOX' && navigator.onLine) {
        const res = await processOutbox();
        if (res.processed > 0) {
          toast(`Synced ${res.processed} queued item(s)`);
          await refreshGlobalIndicators();
        }
      }
    });
  }

  // Celestial scroll progress indicator (compositor-only scaleX)
  const progressBar = document.getElementById('scrollProgress');
  if (progressBar) {
    let ticking = false;
    const updateProgress = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      progressBar.style.transform = `scaleX(${ratio})`;
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateProgress);
      }
    }, { passive: true });
    updateProgress();
  }
}

// ---------- Network Watch ----------
let hasInitialNetTick = false;
watchOnline(async (online) => {
  appState.isOnline = online;
  await refreshGlobalIndicators();
  if (!hasInitialNetTick) {
    hasInitialNetTick = true;
    return;
  }
  if (online) {
    toast('Back online — processing queued items…');
    const result = await processOutbox();
    if (result.processed > 0) {
      toast(`Processed ${result.processed} item(s)`, { type: 'success' });
    }
    await refreshGlobalIndicators();
    if (appState.route === 'sync' || appState.route === 'dashboard') {
      navigate(appState.route);
    }
  } else {
    toast('Offline mode — changes are saved safely on device.');
  }
});

// ---------- Boot ----------
(async function boot() {
  await loadSettings();
  wireShellEvents();
  updateInstallButton();

  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    navigator.storage.persist().catch(() => {});
  }

  getBackendSyncStatus().then((status) => {
    appState.backendStatus = status;
  }).catch(() => {});

  await navigate('dashboard');
  await checkOverdueReminders();
})();
