/**
 * Cloud Dynasty — Official Brand Identity, Original Geometric Emblem & Tokens
 * Tagline: Beyond Boundaries, Beyond Time.
 * Signature: Built on Vision, United by Purpose, Defined by Infinity.
 * Philosophy: Infinite Possibilities, One Eternal Dynasty.
 */

import { escapeHtml } from './utils.js';

export const CLOUD_DYNASTY = {
  name: 'CLOUD DYNASTY',
  product: 'PocketOffline',
  tagline: 'Beyond Boundaries, Beyond Time.',
  signature: 'Built on Vision, United by Purpose, Defined by Infinity.',
  philosophy: 'Infinite Possibilities, One Eternal Dynasty.',
  statementLead: 'We were never made to fit the sky.',
  statementSub: 'We were made to redefine infinity.',
  principles: [
    { name: 'Eternal', desc: 'Timeless precision engineered beyond temporary trends.' },
    { name: 'Celestial', desc: 'Calm cosmic depth built for clarity across every horizon.' },
    { name: 'Sovereign', desc: 'Local-first ownership, authority, and resilient independence.' },
    { name: 'Intelligent', desc: 'Disciplined simplicity, modular craft, and decisive utility.' }
  ],
  signatureLines: [
    'The Future Has No Ceiling.',
    'An Empire of Infinite Possibilities.',
    'Where Vision Becomes Legacy.',
    'Born Beyond the Ordinary.'
  ],
  palette: [
    { name: 'Infinite Black', hex: '#030509', token: '--cd-black', role: 'Primary canvas' },
    { name: 'Midnight Navy', hex: '#080F1D', token: '--cd-midnight', role: 'Atmospheric depth' },
    { name: 'Midnight Surface', hex: '#101827', token: '--cd-surface', role: 'Glass elevation' },
    { name: 'Cloud Silver', hex: '#D9E0E8', token: '--cd-silver', role: 'Intelligence & wordmark' },
    { name: 'Eternal Ivory', hex: '#F4F3EF', token: '--cd-ivory', role: 'Primary ink & Light Realm' },
    { name: 'Royal Platinum', hex: '#AAB7C8', token: '--cd-platinum', role: 'Fine borders & links' },
    { name: 'Dynasty Gold', hex: '#C8A96B', token: '--cd-gold', role: 'Prestige accent' },
    { name: 'Cosmic Blue', hex: '#315D91', token: '--cd-blue', role: 'Infinity & horizon' },
    { name: 'Nebula Violet', hex: '#6550A0', token: '--cd-violet', role: 'Celestial balance' }
  ],
  gradients: [
    { name: 'Infinite Horizon', spec: 'Infinite Black → Midnight Navy', css: 'linear-gradient(135deg, #030509 0%, #080F1D 100%)' },
    { name: 'Platinum Intelligence', spec: 'Platinum → Cloud Silver', css: 'linear-gradient(135deg, #AAB7C8 0%, #D9E0E8 100%)' },
    { name: 'Sovereign Gold', spec: 'Dynasty Gold → Transparent', css: 'linear-gradient(135deg, rgba(200,169,107,0.85) 0%, rgba(3,5,9,0.05) 100%)' },
    { name: 'Celestial Infinity', spec: 'Cosmic Blue → Nebula Violet', css: 'linear-gradient(135deg, #315D91 0%, #6550A0 100%)' },
    { name: 'Light Realm Veil', spec: 'Ivory → Platinum', css: 'linear-gradient(135deg, #F4F3EF 0%, #AAB7C8 100%)' }
  ],
  typefaces: [
    { role: 'Primary Headings', family: 'Cormorant Garamond', cssVar: '--cd-heading', sample: 'Royal in presence. Eternal in identity.' },
    { role: 'Secondary Headings', family: 'Instrument Serif', cssVar: '--cd-display', italic: true, sample: 'We were made to redefine infinity.' },
    { role: 'Body Typography', family: 'Manrope', cssVar: '--cd-body', sample: 'Offline-first precision designed for teams operating beyond signal.' },
    { role: 'Navigation', family: 'Space Grotesk', cssVar: '--cd-nav', sample: 'Work Orders  Customers  Billing  Reports' },
    { role: 'Technical Labels', family: 'IBM Plex Mono', cssVar: '--cd-label', sample: 'CD-01 · #C8A96B · 24.08.2026 · SYNC READY' }
  ],
  ecosystem: [
    { num: '01', name: 'Work Orders', desc: 'Offline checklists, forms, photos, signatures & GPS.', route: 'jobs' },
    { num: '02', name: 'Customer CRM', desc: 'Profiles, service sites, assets & full history.', route: 'customers' },
    { num: '03', name: 'Field Team', desc: 'Technician schedules, availability & UI roles.', route: 'technicians' },
    { num: '04', name: 'Billing Ledger', desc: 'Estimates, invoices & manual offline payments.', route: 'invoices' },
    { num: '05', name: 'Analytics', desc: 'Operational charts, CSV & printable PDFs.', route: 'reports' },
    { num: '06', name: 'Sync Queue', desc: 'Resilient outbox, conflict resolver & backups.', route: 'sync' }
  ],
  pillars: [
    { num: '01', label: 'The Entrance', title: 'The Dynasty Begins' },
    { num: '02', label: 'The Identity', title: 'The DNA of a Dynasty' },
    { num: '03', label: 'The Empire', title: 'The Ecosystem' },
    { num: '04', label: 'The Creation', title: 'Ideas Into Reality' },
    { num: '05', label: 'The Vision', title: 'Beyond the Horizon' },
    { num: '06', label: 'The Legacy', title: 'Stories That Remain' },
    { num: '07', label: 'The Connection', title: 'Enter the Dynasty' }
  ]
};

/**
 * Original geometric Cloud Dynasty Emblem:
 * An open celestial horizon arc cradling an orbital diamond crown & sovereign star peak.
 */
export function renderDynastyEmblem({ size = 28, className = '', animated = false } = {}) {
  const cls = ['cd-emblem', animated ? 'is-animated' : '', className].filter(Boolean).join(' ');
  return `
    <svg class="${escapeHtml(cls)}" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle class="cd-emblem-orbit" cx="24" cy="24" r="19" stroke="currentColor" stroke-width="1.25" stroke-opacity="0.38" stroke-dasharray="92 28" />
      <path class="cd-emblem-arc" d="M8.5 29.5C13.2 25 18.4 23 24 23C29.6 23 34.8 25 39.5 29.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-opacity="0.8" />
      <path class="cd-emblem-diamond" d="M24 9L32 21L24 33L16 21L24 9Z" stroke="var(--cd-gold)" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M24 14.5L28 21L24 27.5L20 21L24 14.5Z" fill="var(--cd-gold)" fill-opacity="0.18" />
      <circle class="cd-emblem-star" cx="24" cy="36.5" r="1.6" fill="var(--cd-gold)" />
      <path d="M13 36.5H20.5M27.5 36.5H35" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-opacity="0.45" />
    </svg>
  `;
}

/**
 * Subtle Monumental Dynasty Footer displayed cleanly at the bottom of primary views.
 */
export function renderDynastyFooter() {
  return `
    <footer class="cd-monument-footer" aria-label="Cloud Dynasty brand footer">
      <div class="cd-footer-rule"></div>
      <div class="cd-footer-grid">
        <div class="cd-footer-wordmark-wrap">
          <span class="cd-footer-emblem">${renderDynastyEmblem({ size: 22 })}</span>
          <span class="cd-footer-wordmark">${escapeHtml(CLOUD_DYNASTY.name)}</span>
        </div>
        <p class="cd-footer-tagline">${escapeHtml(CLOUD_DYNASTY.tagline)}</p>
        <p class="cd-footer-signature">${escapeHtml(CLOUD_DYNASTY.signature)}</p>
      </div>
    </footer>
  `;
}
