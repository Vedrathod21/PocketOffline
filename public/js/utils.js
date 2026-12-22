/**
 * PocketOffline — Shared Utilities, Formatting, Validation & Media Helpers
 * Cloud Dynasty · Zero external dependencies
 */

export function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

/**
 * Only allow safe raster image data URLs (blocks SVG/HTML script injection).
 */
export function safeImageDataUrl(url) {
  if (typeof url !== 'string') return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url.trim())) {
    return url.trim();
  }
  return '';
}

/**
 * Allow safe downloadable/previewable data URLs for stored attachments.
 */
export function safeAttachmentDataUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (/^data:(image\/(png|jpeg|jpg|webp|gif)|application\/pdf|text\/plain|text\/csv);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function safeHttpUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function safeFilename(name, fallback = 'attachment') {
  const cleaned = String(name || fallback)
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 80);
  return cleaned || fallback;
}

export function formatCurrency(amount, currency = 'USD', locale = 'en-US') {
  const num = Number(amount);
  const safeNum = Number.isFinite(num) ? num : 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2
    }).format(safeNum);
  } catch {
    return `$${safeNum.toFixed(2)}`;
  }
}

export function formatDate(input, opts) {
  if (!input) return '—';
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, opts || {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export function formatDateTime(input) {
  if (!input) return '—';
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function formatRelative(ts) {
  if (!ts) return '—';
  const diff = Date.now() - Number(ts);
  const abs = Math.abs(diff);
  const future = diff < 0;
  if (abs < 60_000) return future ? 'in <1m' : 'just now';
  if (abs < 3_600_000) {
    const m = Math.round(abs / 60_000);
    return future ? `in ${m}m` : `${m}m ago`;
  }
  if (abs < 86_400_000) {
    const h = Math.round(abs / 3_600_000);
    return future ? `in ${h}h` : `${h}h ago`;
  }
  const days = Math.round(abs / 86_400_000);
  return future ? `in ${days}d` : `${days}d ago`;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function toDateInputValue(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromDateInputValue(str) {
  if (!str) return null;
  const parts = String(str).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0).getTime();
}

export function isJobOverdue(job) {
  if (!job || job.archived || job.status === 'complete' || job.status === 'cancelled') return false;
  if (!job.dueDate) return false;
  return Number(job.dueDate) < Date.now() - 1000 * 60 * 5;
}

/**
 * Haversine great-circle distance in kilometers between two lat/lng points.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const vals = [lat1, lng1, lat2, lng2].map(Number);
  if (vals.some((v) => !Number.isFinite(v))) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(vals[2] - vals[0]);
  const dLon = toRad(vals[3] - vals[1]);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(vals[0])) * Math.cos(toRad(vals[2])) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Deterministic financial math for estimates & invoices.
 */
export function calculateInvoiceTotals({ items = [], taxRate = 0, discountType = 'amount', discountValue = 0 } = {}) {
  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(0, Number(item.qty) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    return sum + qty * price;
  }, 0);

  const rawDiscount = Math.max(0, Number(discountValue) || 0);
  const discount = discountType === 'percent'
    ? Math.min(subtotal, subtotal * (Math.min(100, rawDiscount) / 100))
    : Math.min(subtotal, rawDiscount);

  const taxableBase = Math.max(0, subtotal - discount);
  const rate = Math.max(0, Math.min(100, Number(taxRate) || 0));
  const tax = taxableBase * (rate / 100);
  const total = taxableBase + tax;

  const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  return {
    subtotal: round(subtotal),
    discount: round(discount),
    taxableBase: round(taxableBase),
    tax: round(tax),
    total: round(total)
  };
}

export function csvEscape(value) {
  let s = String(value ?? '');
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toCsv(headers, rows) {
  const head = headers.map((h) => csvEscape(h.label)).join(',');
  const body = rows.map((row) => headers.map((h) => csvEscape(typeof h.value === 'function' ? h.value(row) : row[h.key])).join(','));
  return [head, ...body].join('\r\n');
}

export function downloadFile(content, filename, mimeType = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFilename(filename, 'export');
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export function debounce(fn, delay = 280) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_DOC_TYPES = new Set(['application/pdf', 'text/plain', 'text/csv']);
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB raw input cap

export function validateAttachmentFile(file) {
  if (!file) return { ok: false, error: 'No file selected.' };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `File exceeds the ${formatBytes(MAX_UPLOAD_BYTES)} limit.` };
  }
  if (ALLOWED_IMAGE_TYPES.has(file.type)) {
    return { ok: true, kind: 'photo', mime: file.type };
  }
  if (ALLOWED_DOC_TYPES.has(file.type)) {
    return { ok: true, kind: 'document', mime: file.type };
  }
  return { ok: false, error: 'Unsupported file type. Upload PNG, JPG, WebP, GIF, PDF, TXT, or CSV.' };
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Compress raster images client-side using HTMLCanvasElement to conserve
 * offline IndexedDB quota while maintaining sharp inspection legibility.
 */
export async function compressImageFile(file, { maxDim = 1600, quality = 0.78 } = {}) {
  const originalDataUrl = await readFileAsDataUrl(file);
  if (typeof document === 'undefined' || typeof Image === 'undefined' || file.type === 'image/gif') {
    return { dataUrl: originalDataUrl, width: null, height: null, size: file.size, mime: file.type, compressed: false };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const targetMime = file.type === 'image/png' ? 'image/jpeg' : file.type;
        const compressedUrl = canvas.toDataURL(targetMime, quality);
        const approxBytes = Math.round((compressedUrl.length * 3) / 4);
        if (approxBytes >= file.size && width === img.width && height === img.height) {
          resolve({ dataUrl: originalDataUrl, width: img.width, height: img.height, size: file.size, mime: file.type, compressed: false });
        } else {
          resolve({ dataUrl: compressedUrl, width, height, size: approxBytes, mime: targetMime, compressed: true });
        }
      } catch {
        resolve({ dataUrl: originalDataUrl, width: img.width || null, height: img.height || null, size: file.size, mime: file.type, compressed: false });
      }
    };
    img.onerror = () => resolve({ dataUrl: originalDataUrl, width: null, height: null, size: file.size, mime: file.type, compressed: false });
    img.src = originalDataUrl;
  });
}

export function buildGoogleMapsUrl({ address, lat, lng }) {
  if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && lat !== null && lng !== null && lat !== '' && lng !== '') {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
  }
  if (address && String(address).trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(address).trim())}`;
  }
  return '';
}

/**
 * Build a safe multi-stop Google Maps directions URL for active field jobs.
 */
export function buildMultiStopRouteUrl(jobs = []) {
  const stops = jobs
    .filter((j) => j && !j.archived && j.status !== 'complete' && j.status !== 'cancelled')
    .map((j) => {
      if (j.lat != null && j.lng != null && j.lat !== '' && j.lng !== '' && Number.isFinite(Number(j.lat)) && Number.isFinite(Number(j.lng))) {
        return `${Number(j.lat)},${Number(j.lng)}`;
      }
      return String(j.address || '').trim();
    })
    .filter(Boolean)
    .slice(0, 9);

  if (!stops.length) return '';
  if (stops.length === 1) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(stops[0])}`;
  }
  const destination = stops[stops.length - 1];
  const waypoints = stops.slice(0, -1).join('|');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&waypoints=${encodeURIComponent(waypoints)}`;
}

/**
 * Calculate the next timestamp for recurring jobs without mutating input.
 */
export function computeNextRecurrenceDate(baseTs, recurrence) {
  if (!recurrence || recurrence === 'none') return null;
  const d = new Date(baseTs || Date.now());
  if (Number.isNaN(d.getTime())) return null;
  if (recurrence === 'weekly') d.setDate(d.getDate() + 7);
  else if (recurrence === 'monthly') d.setMonth(d.getMonth() + 1);
  else if (recurrence === 'quarterly') d.setMonth(d.getMonth() + 3);
  else if (recurrence === 'yearly') d.setFullYear(d.getFullYear() + 1);
  else return null;
  return d.getTime();
}
