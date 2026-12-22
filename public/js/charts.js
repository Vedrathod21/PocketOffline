/**
 * PocketOffline — Zero-Dependency Inline SVG Charts
 * Crisp at all pixel densities and 100% offline-ready.
 */

import { escapeHtml } from './utils.js';

export function renderBarChart(data = [], { height = 190, formatValue = (v) => String(v), color = 'var(--po-gold)' } = {}) {
  if (!data.length) {
    return '<div class="po-chart-empty">No data for this period.</div>';
  }
  const max = Math.max(1, ...data.map((d) => Number(d.value) || 0));
  const width = 560;
  const padTop = 24;
  const padBottom = 34;
  const padX = 24;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const step = plotW / data.length;
  const barW = Math.min(44, Math.max(14, step * 0.54));

  const gridLines = [0, 0.5, 1].map((f) => {
    const y = padTop + plotH * (1 - f);
    return `<line x1="${padX}" y1="${y}" x2="${width - padX}" y2="${y}" stroke="var(--po-border)" stroke-dasharray="${f === 0 ? '' : '3 3'}" stroke-width="1" />`;
  }).join('');

  const bars = data.map((d, idx) => {
    const val = Math.max(0, Number(d.value) || 0);
    const barH = Math.max(val > 0 ? 4 : 0, (val / max) * plotH);
    const x = padX + idx * step + (step - barW) / 2;
    const y = padTop + plotH - barH;
    const cx = x + barW / 2;
    return `
      <g>
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" fill="${d.color || color}" opacity="${val === 0 ? 0.25 : 0.92}">
          <title>${escapeHtml(d.label)}: ${escapeHtml(formatValue(val))}</title>
        </rect>
        <text x="${cx}" y="${Math.max(12, y - 6)}" text-anchor="middle" fill="var(--po-text-muted)" font-size="11" font-family="var(--po-mono)">${escapeHtml(formatValue(val))}</text>
        <text x="${cx}" y="${height - 12}" text-anchor="middle" fill="var(--po-text-muted)" font-size="11" font-family="var(--po-body)">${escapeHtml(d.label)}</text>
      </g>
    `;
  }).join('');

  return `
    <svg class="po-svg-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Bar chart">
      ${gridLines}
      ${bars}
    </svg>
  `;
}

export function renderDonutChart(segments = [], { size = 148, stroke = 16, centerLabel = '', centerValue = '' } = {}) {
  const clean = segments.filter((s) => Number(s.value) > 0);
  const total = clean.reduce((sum, s) => sum + Number(s.value), 0);
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circ = 2 * Math.PI * r;

  let offset = 0;
  const arcs = total > 0
    ? clean.map((s) => {
        const frac = Number(s.value) / total;
        const len = frac * circ;
        const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${stroke}" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})" />`;
        offset += len;
        return el;
      }).join('')
    : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--po-border)" stroke-width="${stroke}" />`;

  const legend = segments.map((s) => `
    <div class="po-donut-row">
      <span class="po-donut-swatch" style="background:${s.color}"></span>
      <span class="po-donut-name">${escapeHtml(s.label)}</span>
      <span class="po-donut-val tabular">${escapeHtml(s.value)}</span>
    </div>
  `).join('');

  return `
    <div class="po-donut-wrap">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Breakdown chart">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--po-surface-2)" stroke-width="${stroke}" />
        ${arcs}
        <text x="${cx}" y="${cy - 2}" text-anchor="middle" fill="var(--po-text)" font-size="22" font-weight="600" font-family="var(--po-mono)">${escapeHtml(centerValue)}</text>
        <text x="${cx}" y="${cy + 15}" text-anchor="middle" fill="var(--po-text-muted)" font-size="11" font-family="var(--po-body)">${escapeHtml(centerLabel)}</text>
      </svg>
      <div class="po-donut-legend">${legend}</div>
    </div>
  `;
}

export function renderHorizontalBars(items = [], { formatValue = (v) => String(v) } = {}) {
  if (!items.length) {
    return '<div class="po-chart-empty">No records to display.</div>';
  }
  const max = Math.max(1, ...items.map((i) => Number(i.value) || 0));
  return `
    <div class="po-hbar-list">
      ${items.map((item) => {
        const pct = Math.max(0, Math.min(100, ((Number(item.value) || 0) / max) * 100));
        return `
          <div class="po-hbar-row">
            <div class="po-hbar-meta">
              <span class="po-hbar-label">${escapeHtml(item.label)}</span>
              <span class="po-hbar-val tabular">${escapeHtml(formatValue(item.value))}${item.sub ? ` <span class="muted">· ${escapeHtml(item.sub)}</span>` : ''}</span>
            </div>
            <div class="po-hbar-track">
              <div class="po-hbar-fill" style="width:${pct}%;background:${item.color || 'var(--po-gold)'}"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}
