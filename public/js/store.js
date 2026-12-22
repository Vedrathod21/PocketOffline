/**
 * PocketOffline — App State, Settings, Theme, Modals, Toasts & Print Utilities
 * Cloud Dynasty
 */

import { getMeta, setMeta, getAllNotifications, addNotification } from './db.js';
import { escapeHtml, safeImageDataUrl } from './utils.js';

export const DEFAULT_SETTINGS = {
  businessName: 'Cloud Dynasty Field Services',
  businessEmail: 'dispatch@clouddynasty.example',
  businessPhone: '',
  businessAddress: '',
  currency: 'USD',
  locale: 'en-US',
  defaultTaxRate: 8.5,
  theme: 'dark',
  activeRole: 'admin', // admin | dispatcher | technician
  activeTechId: 'tech-1',
  gpsConsent: false,
  notifyReminders: true,
  notifySyncFailures: true,
  notifyBrowser: false
};

export const ROLE_LABELS = {
  admin: 'Admin',
  dispatcher: 'Dispatcher',
  technician: 'Field Tech'
};

export const ROLE_PERMISSIONS = {
  admin: { manageTeam: true, manageBilling: true, deleteJobs: true, archiveJobs: true, manageSettings: true, editJobs: true, exportData: true },
  dispatcher: { manageTeam: false, manageBilling: true, deleteJobs: false, archiveJobs: true, manageSettings: false, editJobs: true, exportData: true },
  technician: { manageTeam: false, manageBilling: false, deleteJobs: false, archiveJobs: false, manageSettings: false, editJobs: true, exportData: false }
};

export const appState = {
  route: 'dashboard',
  selectedJobId: null,
  selectedCustomerId: null,
  selectedInvoiceId: null,
  jobTab: 'overview',
  isOnline: typeof navigator === 'undefined' || navigator.onLine !== false,
  settings: { ...DEFAULT_SETTINGS },
  unreadNotifications: 0,
  syncSummary: { total: 0, pending: 0, syncing: 0, synced: 0, failed: 0, conflict: 0 },
  backendStatus: { configured: false, mode: 'local-outbox', provider: 'Local Outbox Adapter' }
};

export function can(permission) {
  const perms = ROLE_PERMISSIONS[appState.settings.activeRole] || ROLE_PERMISSIONS.admin;
  return Boolean(perms[permission]);
}

export async function loadSettings() {
  const saved = await getMeta('settings', {});
  appState.settings = { ...DEFAULT_SETTINGS, ...(saved || {}) };
  try {
    const localTheme = localStorage.getItem('po_theme');
    if (localTheme === 'light' || localTheme === 'dark') {
      appState.settings.theme = localTheme;
    }
  } catch { /* ignore */ }
  applyTheme(appState.settings.theme);
  return appState.settings;
}

export async function saveSettings(patch) {
  appState.settings = { ...appState.settings, ...patch };
  await setMeta('settings', appState.settings);
  if (patch.theme) {
    applyTheme(patch.theme);
  }
  return appState.settings;
}

export function applyTheme(theme) {
  const mode = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', mode);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'light' ? '#F4F3EF' : '#030509');
  }
  try {
    localStorage.setItem('po_theme', mode);
  } catch { /* ignore */ }
}

// ---------- Toast ----------
let toastTimer = null;
export function toast(msg, { type = 'info', ms = 3000 } = {}) {
  const el = document.getElementById('toast');
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = msg;
  el.className = `po-toast show ${type}`;
  el.hidden = false;
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
    el.hidden = true;
  }, ms);
}

// ---------- Modal & Confirm ----------
let activeModalCleanup = null;

export function closeModal() {
  const root = document.getElementById('modalRoot');
  if (root) {
    root.innerHTML = '';
    root.hidden = true;
  }
  document.body.classList.remove('modal-open');
  if (typeof activeModalCleanup === 'function') {
    activeModalCleanup();
    activeModalCleanup = null;
  }
}

export function openModal({ title, bodyHtml, footerHtml = '', size = 'md', onMount = null }) {
  closeModal();
  const root = document.getElementById('modalRoot');
  if (!root) return null;
  root.hidden = false;
  root.innerHTML = `
    <div class="po-modal-backdrop" data-modal-close="backdrop">
      <div class="po-modal po-modal-${size}" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <div class="po-modal-header">
          <h3 id="modalTitle">${escapeHtml(title)}</h3>
          <button type="button" class="po-icon-btn" data-modal-close="btn" aria-label="Close dialog">×</button>
        </div>
        <div class="po-modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="po-modal-footer">${footerHtml}</div>` : ''}
      </div>
    </div>
  `;
  document.body.classList.add('modal-open');

  const onKey = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', onKey);
  activeModalCleanup = () => document.removeEventListener('keydown', onKey);

  root.querySelectorAll('[data-modal-close]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.dataset.modalClose === 'backdrop' && e.target !== el) return;
      closeModal();
    });
  });

  const modalEl = root.querySelector('.po-modal');
  if (typeof onMount === 'function') {
    onMount(modalEl, closeModal);
  }
  return modalEl;
}

export function confirmDialog({ title = 'Confirm action', message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let resolved = false;
    const finish = (val) => {
      if (resolved) return;
      resolved = true;
      closeModal();
      resolve(val);
    };
    openModal({
      title,
      size: 'sm',
      bodyHtml: `<p class="po-modal-copy">${escapeHtml(message)}</p>`,
      footerHtml: `
        <button type="button" class="po-btn ghost" id="confirmCancel">Cancel</button>
        <button type="button" class="po-btn ${danger ? 'danger' : 'primary'}" id="confirmOk">${escapeHtml(confirmLabel)}</button>
      `,
      onMount: (el) => {
        el.querySelector('#confirmCancel').addEventListener('click', () => finish(false));
        el.querySelector('#confirmOk').addEventListener('click', () => finish(true));
      }
    });
    const origClose = activeModalCleanup;
    activeModalCleanup = () => {
      if (origClose) origClose();
      if (!resolved) {
        resolved = true;
        resolve(false);
      }
    };
  });
}

// ---------- Notifications ----------
export async function notifyUser({ title, body = '', level = 'info', entityType = null, entityId = null }) {
  await addNotification({ title, body, level, entityType, entityId });
  await refreshNotificationBadge();
  if (
    appState.settings.notifyBrowser &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(title, { body });
    } catch { /* ignore */ }
  }
}

export async function refreshNotificationBadge() {
  const all = await getAllNotifications();
  const unread = all.filter((n) => !n.read).length;
  appState.unreadNotifications = unread;
  const badge = document.getElementById('notifCount');
  if (badge) {
    badge.textContent = unread > 99 ? '99+' : String(unread);
    badge.hidden = unread === 0;
  }
  return unread;
}

// ---------- Printable Report / PDF via Browser Print ----------
export function openPrintableReport({ title, bodyHtml }) {
  const area = document.getElementById('printArea');
  if (!area) return;
  area.innerHTML = `
    <div class="po-print-doc">
      <div class="po-print-head">
        <div>
          <div class="po-print-brand">${escapeHtml(appState.settings.businessName)}</div>
          <div class="po-print-meta">${escapeHtml(appState.settings.businessEmail || '')}${appState.settings.businessPhone ? ` · ${escapeHtml(appState.settings.businessPhone)}` : ''}</div>
        </div>
        <div class="po-print-title-block">
          <h1>${escapeHtml(title)}</h1>
          <div class="po-print-meta">Generated ${new Date().toLocaleString()}</div>
        </div>
      </div>
      ${bodyHtml}
    </div>
  `;
  const prevTitle = document.title;
  document.title = title;
  window.print();
  setTimeout(() => {
    document.title = prevTitle;
  }, 500);
}

export function renderSafeSignaturePreview(sigObj) {
  if (!sigObj) return '';
  const dataUrl = typeof sigObj === 'string' ? sigObj : sigObj.dataUrl;
  const safe = safeImageDataUrl(dataUrl);
  if (!safe) return '';
  const signer = typeof sigObj === 'object' && sigObj.signerName ? sigObj.signerName : '';
  const signedAt = typeof sigObj === 'object' && sigObj.signedAt ? new Date(sigObj.signedAt).toLocaleString() : '';
  return `
    <div class="po-sig-preview">
      <img src="${safe}" alt="Saved signature" />
      <div class="po-sig-meta">
        ${signer ? `<span>${escapeHtml(signer)}</span>` : ''}
        ${signedAt ? `<span>${escapeHtml(signedAt)}</span>` : ''}
      </div>
    </div>
  `;
}

// Navigation hook registered by app.js
let navHandler = () => {};
export function setNavHandler(fn) {
  navHandler = fn;
}
export function navigate(route, params = {}) {
  navHandler(route, params);
}
