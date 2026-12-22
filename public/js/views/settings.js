/**
 * PocketOffline — Settings & Customization View
 * Theme (Dark/Light), Business Profile, Currency/Locale, Role Preview,
 * GPS Consent, Notifications, PWA Install, and Data Management.
 */

import { getAllTechnicians, wipeAllData, exportBackup } from '../db.js';
import { appState, saveSettings, toast, confirmDialog, navigate } from '../store.js';
import { seedDemoData } from '../seed.js';
import { escapeHtml, downloadFile } from '../utils.js';

export async function renderSettingsView(container, { onDataChanged, pwaInstall }) {
  const techs = await getAllTechnicians();
  const s = appState.settings;
  const installReady = pwaInstall?.canPrompt?.() || false;
  const isIOS = pwaInstall?.isIOS?.() || false;
  const isStandalone = pwaInstall?.isStandalone?.() || false;

  container.innerHTML = `
    <div class="po-page-head">
      <div>
        <h1 class="po-page-title">Settings</h1>
        <p class="po-page-sub">Appearance, regional preferences, privacy consent & local data controls</p>
      </div>
    </div>

    <form id="settingsForm" class="po-settings-stack">
      <section class="po-panel">
        <h2>Business Profile</h2>
        <div class="po-form-grid">
          <div class="po-field full">
            <label for="st-bname">Business name</label>
            <input id="st-bname" value="${escapeHtml(s.businessName)}" />
          </div>
          <div class="po-field">
            <label for="st-bemail">Dispatch email</label>
            <input id="st-bemail" type="email" value="${escapeHtml(s.businessEmail)}" />
          </div>
          <div class="po-field">
            <label for="st-bphone">Phone</label>
            <input id="st-bphone" value="${escapeHtml(s.businessPhone)}" />
          </div>
          <div class="po-field full">
            <label for="st-baddr">Business address</label>
            <input id="st-baddr" value="${escapeHtml(s.businessAddress)}" />
          </div>
        </div>
      </section>

      <section class="po-panel">
        <h2>Appearance & Regional Settings</h2>
        <div class="po-form-grid">
          <div class="po-field">
            <label for="st-theme">Color theme</label>
            <select id="st-theme">
              <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Infinite Black (Celestial Dark)</option>
              <option value="light" ${s.theme === 'light' ? 'selected' : ''}>Eternal Ivory (The Light Realm)</option>
            </select>
          </div>
          <div class="po-field">
            <label for="st-currency">Currency</label>
            <select id="st-currency">
              ${['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR'].map((c) => `<option value="${c}" ${s.currency === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="po-field">
            <label for="st-locale">Regional locale</label>
            <select id="st-locale">
              ${[['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-CA', 'English (Canada)'], ['en-IN', 'English (India)'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français']].map(([code, lbl]) => `<option value="${code}" ${s.locale === code ? 'selected' : ''}>${lbl}</option>`).join('')}
            </select>
          </div>
          <div class="po-field">
            <label for="st-tax">Default tax rate (%)</label>
            <input id="st-tax" type="number" step="0.1" min="0" max="100" value="${escapeHtml(s.defaultTaxRate)}" />
          </div>
        </div>
      </section>

      <section class="po-panel">
        <h2>Role & Privacy Controls</h2>
        <div class="po-form-grid">
          <div class="po-field">
            <label for="st-role">Active UI permission role</label>
            <select id="st-role">
              <option value="admin" ${s.activeRole === 'admin' ? 'selected' : ''}>Admin (Full local access)</option>
              <option value="dispatcher" ${s.activeRole === 'dispatcher' ? 'selected' : ''}>Dispatcher (Billing & archive)</option>
              <option value="technician" ${s.activeRole === 'technician' ? 'selected' : ''}>Field Tech (Job execution only)</option>
            </select>
          </div>
          <div class="po-field">
            <label for="st-tech">Active technician profile</label>
            <select id="st-tech">
              ${techs.map((t) => `<option value="${escapeHtml(t.id)}" ${s.activeTechId === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('') || '<option value="">None configured</option>'}
            </select>
          </div>
        </div>
        <p class="po-list-meta" style="margin-top:8px">
          Note: Local role switching governs client-side UI workflows. Multi-user server-side enforcement requires an authenticated backend.
        </p>

        <div class="po-toggle-list" style="margin-top:16px">
          <label class="po-toggle-row">
            <input type="checkbox" id="st-gps" ${s.gpsConsent ? 'checked' : ''} />
            <span><strong>Explicit GPS location consent</strong> — allow check-in/check-out coordinates to be saved locally on work orders.</span>
          </label>
          <label class="po-toggle-row">
            <input type="checkbox" id="st-nrem" ${s.notifyReminders ? 'checked' : ''} />
            <span>Show overdue work order reminders in notification drawer.</span>
          </label>
          <label class="po-toggle-row">
            <input type="checkbox" id="st-nsync" ${s.notifySyncFailures ? 'checked' : ''} />
            <span>Alert on sync failures and conflict detections.</span>
          </label>
          <label class="po-toggle-row">
            <input type="checkbox" id="st-nbrowser" ${s.notifyBrowser ? 'checked' : ''} />
            <span>Enable browser push notifications (when supported and granted).</span>
          </label>
        </div>
      </section>

      <div class="po-btn-row">
        <button type="submit" class="po-btn primary">Save Settings</button>
      </div>
    </form>

    <section class="po-panel" style="margin-top:20px">
      <h2>App Installation & Integration Status</h2>
      <p class="po-list-meta" style="margin-bottom:12px">
        ${isStandalone
          ? 'PocketOffline is currently running as an installed app.'
          : installReady
            ? 'Install PocketOffline to your home screen or desktop for full offline launch.'
            : isIOS
              ? 'On iPhone/iPad Safari, tap Share → Add to Home Screen to install PocketOffline.'
              : 'Use your browser address bar install menu when available to install PocketOffline offline.'}
      </p>
      <div class="po-btn-row">
        ${!isStandalone && installReady ? '<button type="button" class="po-btn primary sm" id="stInstallPwa">Install App</button>' : ''}
        <button type="button" class="po-btn ghost sm" id="stOpenBrand">View Brand Architecture</button>
        <button type="button" class="po-btn ghost sm" id="stExportBackup">Export JSON Backup</button>
        <button type="button" class="po-btn ghost sm" id="stLoadDemo">Load Demo Data</button>
        <button type="button" class="po-btn danger sm" id="stResetAll">Wipe Local Data</button>
      </div>
    </section>
  `;

  container.querySelector('#st-theme').addEventListener('change', async (e) => {
    await saveSettings({ theme: e.target.value });
  });

  container.querySelector('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const wantsBrowserNotif = container.querySelector('#st-nbrowser').checked;
    if (wantsBrowserNotif && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => {});
    }
    await saveSettings({
      businessName: container.querySelector('#st-bname').value.trim() || 'Cloud Dynasty Field Services',
      businessEmail: container.querySelector('#st-bemail').value.trim(),
      businessPhone: container.querySelector('#st-bphone').value.trim(),
      businessAddress: container.querySelector('#st-baddr').value.trim(),
      theme: container.querySelector('#st-theme').value,
      currency: container.querySelector('#st-currency').value,
      locale: container.querySelector('#st-locale').value,
      defaultTaxRate: Number(container.querySelector('#st-tax').value) || 0,
      activeRole: container.querySelector('#st-role').value,
      activeTechId: container.querySelector('#st-tech').value,
      gpsConsent: container.querySelector('#st-gps').checked,
      notifyReminders: container.querySelector('#st-nrem').checked,
      notifySyncFailures: container.querySelector('#st-nsync').checked,
      notifyBrowser: wantsBrowserNotif
    });
    toast('Settings saved locally', { type: 'success' });
    await onDataChanged();
  });

  container.querySelector('#stInstallPwa')?.addEventListener('click', async () => {
    await pwaInstall?.promptInstall?.();
  });

  container.querySelector('#stOpenBrand')?.addEventListener('click', () => navigate('dynasty'));

  container.querySelector('#stExportBackup').addEventListener('click', async () => {
    const archive = await exportBackup();
    downloadFile(JSON.stringify(archive, null, 2), `pocketoffline-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    toast('Backup exported', { type: 'success' });
  });

  container.querySelector('#stLoadDemo').addEventListener('click', async () => {
    await seedDemoData();
    toast('Demo workspace loaded', { type: 'success' });
    await onDataChanged();
  });

  container.querySelector('#stResetAll').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Wipe all local data?',
      message: 'This permanently clears all jobs, customers, invoices, photos, and queued sync items from this device. Export a backup first if needed.',
      confirmLabel: 'Wipe Everything',
      danger: true
    });
    if (!ok) return;
    await wipeAllData();
    toast('All local records cleared');
    await onDataChanged();
    await renderSettingsView(container, { onDataChanged, pwaInstall });
  });
}
