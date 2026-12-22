/**
 * Cloud Dynasty — Brand Architecture View
 * Live presentation of the Seven Pillars, Celestial Sovereignty Palette,
 * Signature Gradients, Typography System, Light Realm & Live Device Milestones.
 */

import { getAllJobs, getAllCustomers, getAllTechnicians, getAllInvoices } from '../db.js';
import { getOutboxSummary } from '../sync.js';
import { CLOUD_DYNASTY, renderDynastyEmblem, renderDynastyFooter } from '../brand.js';
import { appState, saveSettings, navigate, toast } from '../store.js';
import { escapeHtml } from '../utils.js';

export async function renderDynastyView(container, { onDataChanged, onNewJob }) {
  const [jobs, customers, technicians, invoices, outbox] = await Promise.all([
    getAllJobs(),
    getAllCustomers(),
    getAllTechnicians(),
    getAllInvoices(),
    getOutboxSummary()
  ]);

  const isLight = appState.settings.theme === 'light';
  const completedJobs = jobs.filter((j) => j.status === 'complete').length;

  container.innerHTML = `
    <div class="cd-arch">
      <!-- 01 · THE ENTRANCE -->
      <section class="cd-pillar cd-entrance">
        <div class="cd-pillar-kicker">01 · The Entrance — The Dynasty Begins</div>
        <div class="cd-entrance-lockup">
          <div class="cd-entrance-emblem">${renderDynastyEmblem({ size: 68, animated: true })}</div>
          <div>
            <h1 class="cd-hero-title">
              ${escapeHtml(CLOUD_DYNASTY.statementLead)}<br/>
              <em>${escapeHtml(CLOUD_DYNASTY.statementSub)}</em>
            </h1>
            <p class="cd-hero-sub">${escapeHtml(CLOUD_DYNASTY.name)} · ${escapeHtml(CLOUD_DYNASTY.tagline)} ${escapeHtml(CLOUD_DYNASTY.philosophy)}</p>
          </div>
        </div>
        <div class="po-btn-row">
          <button type="button" class="po-btn primary" id="cdToggleRealmBtn">
            ${isLight ? 'Return to Infinite Black' : 'Enter the Light Realm'}
          </button>
          <button type="button" class="po-btn ghost" id="cdNewJobBtn">New Work Order</button>
        </div>
      </section>

      <!-- 02 · THE IDENTITY -->
      <section class="cd-pillar">
        <div class="cd-pillar-kicker">02 · The Identity — The DNA of a Dynasty</div>
        <h2 class="cd-section-title">Royal in presence. <em>Futuristic in execution.</em></h2>
        <div class="cd-principles-grid">
          ${CLOUD_DYNASTY.principles.map((p, i) => `
            <article class="cd-glass-card">
              <span class="cd-card-index">0${i + 1}</span>
              <h3>${escapeHtml(p.name)}</h3>
              <p>${escapeHtml(p.desc)}</p>
            </article>
          `).join('')}
        </div>
      </section>

      <!-- 03 · THE EMPIRE -->
      <section class="cd-pillar">
        <div class="cd-pillar-kicker">03 · The Empire — The Ecosystem</div>
        <h2 class="cd-section-title">One sovereign workspace, <em>six connected divisions.</em></h2>
        <div class="cd-ecosystem-grid">
          ${CLOUD_DYNASTY.ecosystem.map((item) => `
            <button type="button" class="cd-glass-card cd-eco-card" data-nav="${escapeHtml(item.route)}">
              <div class="cd-eco-top">
                <span class="cd-card-index">${escapeHtml(item.num)}</span>
                <span class="cd-eco-arrow" aria-hidden="true">↗</span>
              </div>
              <h3>${escapeHtml(item.name)}</h3>
              <p>${escapeHtml(item.desc)}</p>
            </button>
          `).join('')}
        </div>
      </section>

      <!-- 04 · THE CREATION -->
      <section class="cd-pillar">
        <div class="cd-pillar-kicker">04 · The Creation — Ideas Into Reality</div>
        <h2 class="cd-section-title">The Celestial Sovereignty Palette</h2>
        <p class="cd-section-lead">Gold represents prestige, silver represents intelligence, and blue represents infinity. Select any swatch to copy its token value.</p>
        <div class="cd-swatch-grid">
          ${CLOUD_DYNASTY.palette.map((c) => `
            <button type="button" class="cd-swatch-card" data-copy-hex="${escapeHtml(c.hex)}" title="Copy ${escapeHtml(c.hex)}">
              <span class="cd-swatch-chip" style="background:${escapeHtml(c.hex)}"></span>
              <span class="cd-swatch-name">${escapeHtml(c.name)}</span>
              <span class="cd-swatch-meta po-mono tabular">${escapeHtml(c.hex)}</span>
              <span class="cd-swatch-role">${escapeHtml(c.role)}</span>
            </button>
          `).join('')}
        </div>

        <h3 class="cd-sub-heading">Signature Gradients</h3>
        <div class="cd-gradient-grid">
          ${CLOUD_DYNASTY.gradients.map((g) => `
            <div class="cd-gradient-card">
              <div class="cd-gradient-bar" style="background:${g.css}"></div>
              <div class="cd-gradient-info">
                <strong>${escapeHtml(g.name)}</strong>
                <span>${escapeHtml(g.spec)}</span>
              </div>
            </div>
          `).join('')}
        </div>

        <h3 class="cd-sub-heading">Typography — The Dynasty Voice</h3>
        <div class="cd-type-list">
          ${CLOUD_DYNASTY.typefaces.map((t) => `
            <div class="cd-type-row">
              <div class="cd-type-meta">
                <span class="cd-type-role">${escapeHtml(t.role)}</span>
                <span class="cd-type-family po-mono">${escapeHtml(t.family)}</span>
              </div>
              <div class="cd-type-sample ${t.italic ? 'is-italic' : ''}" style="font-family:var(${escapeHtml(t.cssVar)})">
                ${escapeHtml(t.sample)}
              </div>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 05 · THE VISION (THE LIGHT REALM) -->
      <section class="cd-light-realm" aria-label="The Light Realm contrast section">
        <div class="cd-light-realm-inner">
          <div class="cd-light-kicker">A Different Dimension · 05</div>
          <h2 class="cd-light-title">
            Not everything extraordinary lives in darkness.<br/>
            <em>Some things are born in light.</em>
          </h2>
          <p class="cd-light-copy">A space dedicated to clarity, imagination and the limitless possibilities of creation.</p>
          <div class="cd-light-actions">
            <button type="button" class="cd-light-btn" id="cdRealmSwitchBtn">
              ${isLight ? 'Switch to Midnight Theme ↗' : 'Preview Light Realm Theme ↗'}
            </button>
          </div>
        </div>
      </section>

      <!-- 06 · THE LEGACY -->
      <section class="cd-pillar">
        <div class="cd-pillar-kicker">06 · The Legacy — Stories That Remain</div>
        <h2 class="cd-section-title">Live records stored on this device.</h2>
        <div class="po-kpi-grid">
          <div class="po-kpi-card">
            <span class="po-kpi-label">Work Orders</span>
            <span class="po-kpi-value tabular">${jobs.length}</span>
            <span class="po-kpi-meta">${completedJobs} completed</span>
          </div>
          <div class="po-kpi-card">
            <span class="po-kpi-label">Customers</span>
            <span class="po-kpi-value tabular">${customers.length}</span>
            <span class="po-kpi-meta">Offline CRM profiles</span>
          </div>
          <div class="po-kpi-card">
            <span class="po-kpi-label">Technicians</span>
            <span class="po-kpi-value tabular">${technicians.length}</span>
            <span class="po-kpi-meta">Field team roster</span>
          </div>
          <div class="po-kpi-card">
            <span class="po-kpi-label">Billing & Sync</span>
            <span class="po-kpi-value tabular">${invoices.length}</span>
            <span class="po-kpi-meta">${outbox.synced} synced ops</span>
          </div>
        </div>

        <div class="cd-lines-grid">
          ${CLOUD_DYNASTY.signatureLines.map((line, idx) => `
            <div class="cd-sig-line">
              <span class="cd-card-index">0${idx + 1}</span>
              <span>${escapeHtml(line)}</span>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 07 · THE CONNECTION -->
      <section class="cd-pillar cd-connection">
        <div class="cd-pillar-kicker">07 · The Connection — Enter the Dynasty</div>
        <h2 class="cd-manifesto-title">${escapeHtml(CLOUD_DYNASTY.name)}</h2>
        <p class="cd-manifesto-tagline">${escapeHtml(CLOUD_DYNASTY.tagline)}</p>
        <p class="cd-manifesto-sig">${escapeHtml(CLOUD_DYNASTY.signature)}</p>
        <div class="po-btn-row" style="justify-content:center">
          <button type="button" class="po-btn primary" data-nav="dashboard">Return to PocketOffline</button>
          <button type="button" class="po-btn ghost" data-nav="sync">Open Sync Queue</button>
          <button type="button" class="po-btn ghost" data-nav="settings">Workspace Settings</button>
        </div>
      </section>

      ${renderDynastyFooter()}
    </div>
  `;

  const toggleTheme = async () => {
    const next = appState.settings.theme === 'light' ? 'dark' : 'light';
    await saveSettings({ theme: next });
    await onDataChanged?.();
    await renderDynastyView(container, { onDataChanged, onNewJob });
    toast(next === 'light' ? 'Entered The Light Realm' : 'Returned to Infinite Black', { type: 'success' });
  };

  container.querySelector('#cdToggleRealmBtn')?.addEventListener('click', toggleTheme);
  container.querySelector('#cdRealmSwitchBtn')?.addEventListener('click', toggleTheme);
  container.querySelector('#cdNewJobBtn')?.addEventListener('click', onNewJob);

  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });

  container.querySelectorAll('[data-copy-hex]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const hex = btn.dataset.copyHex;
      try {
        await navigator.clipboard.writeText(hex);
        toast(`Copied ${hex}`, { type: 'success' });
      } catch {
        toast(`Color token: ${hex}`);
      }
    });
  });
}
