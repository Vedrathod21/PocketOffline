/**
 * PocketOffline — Main Application
 * Cloud Dynasty · Offline-first micro-FSM companion
 */

import {
  putJob, getJob, getAllJobs, addOutbox, getPendingOutbox,
  putPhoto, getPhotosForJob, uuid
} from './db.js';
import { processOutbox, watchOnline } from './sync.js';

// ---------- State ----------
let currentJobId = null;
let isOnline = navigator.onLine;

// ---------- DOM helpers ----------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function toast(msg, ms = 2800) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  el.classList.add('show');
  setTimeout(() => {
    el.classList.remove('show');
    el.hidden = true;
  }, ms);
}

function showView(name) {
  $$('.view').forEach(v => v.classList.remove('active'));
  $(`#view-${name}`).classList.add('active');
}

// ---------- Network status ----------
function updateNetUI(online) {
  isOnline = online;
  const dot = $('#netDot');
  const label = $('#netLabel');
  if (online) {
    dot.className = 'cd-dot online';
    label.textContent = 'Online';
  } else {
    dot.className = 'cd-dot offline';
    label.textContent = 'Offline';
  }
}

watchOnline(async (online) => {
  updateNetUI(online);
  if (online) {
    toast('Back online — syncing…');
    const result = await processOutbox();
    if (result.processed > 0) {
      toast(`Synced ${result.processed} item(s)`);
      await refreshQueueBanner();
      await renderJobList();
    }
  }
});

// ---------- Queue banner ----------
async function refreshQueueBanner() {
  const pending = await getPendingOutbox();
  const banner = $('#queueBanner');
  if (pending.length) {
    banner.hidden = false;
    $('#queueCount').textContent = pending.length;
  } else {
    banner.hidden = true;
  }
}

// ---------- Demo seed ----------
const DEMO_JOBS = [
  {
    id: 'demo-1',
    title: 'HVAC Filter Replacement',
    client: 'Meridian Towers',
    address: 'Basement Mech Room B-12',
    status: 'open',
    syncStatus: 'local',
    checklist: [
      { id: 'c1', text: 'Shut down unit & lockout', done: false },
      { id: 'c2', text: 'Remove old filter & bag', done: false },
      { id: 'c3', text: 'Install new MERV-13 filter', done: false },
      { id: 'c4', text: 'Inspect belts & bearings', done: false },
      { id: 'c5', text: 'Restart & verify airflow', done: false }
    ],
    form: {
      filterSize: '',
      serial: '',
      notes: '',
      hours: ''
    },
    signature: null,
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now() - 3600000
  },
  {
    id: 'demo-2',
    title: 'Boiler Safety Inspection',
    client: 'Rural School District',
    address: 'Main Plant — No cell coverage',
    status: 'open',
    syncStatus: 'local',
    checklist: [
      { id: 'c1', text: 'Visual inspection of vessel', done: false },
      { id: 'c2', text: 'Test low-water cutoff', done: false },
      { id: 'c3', text: 'Check relief valve operation', done: false },
      { id: 'c4', text: 'Record pressure & temp', done: false },
      { id: 'c5', text: 'Sign safety log', done: false }
    ],
    form: {
      pressure: '',
      temperature: '',
      notes: '',
      inspector: ''
    },
    signature: null,
    createdAt: Date.now() - 172800000,
    updatedAt: Date.now() - 7200000
  }
];

async function seedDemo() {
  for (const j of DEMO_JOBS) {
    await putJob({ ...j });
  }
  toast('Demo jobs loaded');
  await renderJobList();
}

// ---------- Job list ----------
async function renderJobList() {
  const list = $('#jobList');
  const jobs = await getAllJobs();
  if (!jobs.length) {
    list.innerHTML = `<div class="empty">No work orders yet.<br/>Create one or load demo data.</div>`;
    return;
  }
  list.innerHTML = jobs.map(j => `
    <article class="job-card" data-id="${j.id}">
      <h3>${escapeHtml(j.title)}</h3>
      <div class="meta">
        <span>${escapeHtml(j.client || '')}</span>
        <span class="badge ${j.syncStatus === 'synced' ? 'synced' : j.status === 'complete' ? 'complete' : 'pending'}">
          ${j.syncStatus === 'synced' ? 'Synced' : j.status === 'complete' ? 'Complete' : 'Local'}
        </span>
      </div>
      <div class="meta" style="margin-top:6px">${escapeHtml(j.address || '')}</div>
    </article>
  `).join('');

  list.querySelectorAll('.job-card').forEach(card => {
    card.addEventListener('click', () => openJob(card.dataset.id));
  });
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// ---------- New job ----------
async function createNewJob() {
  const id = uuid();
  const job = {
    id,
    title: 'New Work Order',
    client: 'Field Client',
    address: 'Location TBD',
    status: 'open',
    syncStatus: 'local',
    checklist: [
      { id: uuid(), text: 'Arrive on site & safety check', done: false },
      { id: uuid(), text: 'Perform primary task', done: false },
      { id: uuid(), text: 'Clean up & document', done: false }
    ],
    form: { notes: '', hours: '', parts: '' },
    signature: null,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  await putJob(job);
  toast('Work order created offline');
  await renderJobList();
  openJob(id);
}

// ---------- Open job ----------
async function openJob(id) {
  currentJobId = id;
  const job = await getJob(id);
  if (!job) return;

  showView('job');
  $('#jobHeader').innerHTML = `
    <h2>${escapeHtml(job.title)}</h2>
    <div class="addr">${escapeHtml(job.client)} · ${escapeHtml(job.address)}</div>
  `;

  renderChecklist(job);
  renderForm(job);
  renderPhotos(job);
  renderSignature(job);

  // tabs
  $$('.cd-tabs .tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === 'checklist');
  });
  $$('.tab-panel').forEach(p => p.classList.remove('active'));
  $('#tab-checklist').classList.add('active');
}

function renderChecklist(job) {
  const panel = $('#tab-checklist');
  panel.innerHTML = (job.checklist || []).map(item => `
    <div class="checklist-item ${item.done ? 'done' : ''}" data-cid="${item.id}">
      <input type="checkbox" id="chk-${item.id}" ${item.done ? 'checked' : ''} />
      <label for="chk-${item.id}">${escapeHtml(item.text)}</label>
    </div>
  `).join('') || '<div class="empty">No checklist items</div>';

  panel.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.addEventListener('change', async () => {
      const cid = cb.closest('.checklist-item').dataset.cid;
      const j = await getJob(currentJobId);
      const item = j.checklist.find(c => c.id === cid);
      if (item) {
        item.done = cb.checked;
        j.updatedAt = Date.now();
        await putJob(j);
        cb.closest('.checklist-item').classList.toggle('done', cb.checked);
      }
    });
  });
}

function renderForm(job) {
  const panel = $('#tab-form');
  const f = job.form || {};
  panel.innerHTML = `
    <div class="form-group">
      <label>Hours on site</label>
      <input type="number" step="0.25" id="f-hours" value="${escapeHtml(f.hours || '')}" placeholder="e.g. 1.5" />
    </div>
    <div class="form-group">
      <label>Parts used / Filter size</label>
      <input type="text" id="f-parts" value="${escapeHtml(f.parts || f.filterSize || '')}" placeholder="Optional" />
    </div>
    <div class="form-group">
      <label>Serial / Asset ID</label>
      <input type="text" id="f-serial" value="${escapeHtml(f.serial || '')}" placeholder="Optional" />
    </div>
    <div class="form-group">
      <label>Technician notes</label>
      <textarea id="f-notes" placeholder="Observations, issues, recommendations…">${escapeHtml(f.notes || '')}</textarea>
    </div>
  `;

  ['f-hours', 'f-parts', 'f-serial', 'f-notes'].forEach(fid => {
    const el = document.getElementById(fid);
    if (!el) return;
    el.addEventListener('change', async () => {
      const j = await getJob(currentJobId);
      j.form = j.form || {};
      if (fid === 'f-hours') j.form.hours = el.value;
      if (fid === 'f-parts') j.form.parts = el.value;
      if (fid === 'f-serial') j.form.serial = el.value;
      if (fid === 'f-notes') j.form.notes = el.value;
      j.updatedAt = Date.now();
      await putJob(j);
    });
  });
}

async function renderPhotos(job) {
  const panel = $('#tab-photos');
  const photos = await getPhotosForJob(job.id);
  panel.innerHTML = `
    <div class="photo-actions">
      <button class="cd-btn ghost" id="btnCapture">📷 Capture / Add Photo</button>
      <input type="file" id="photoInput" accept="image/*" capture="environment" />
    </div>
    <div class="photo-grid" id="photoGrid">
      ${photos.map(p => `<img class="photo-thumb" src="${p.dataUrl}" alt="job photo" />`).join('')}
    </div>
    ${photos.length === 0 ? '<div class="empty">No photos yet</div>' : ''}
  `;

  $('#btnCapture').addEventListener('click', () => $('#photoInput').click());
  $('#photoInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const photo = {
        id: uuid(),
        jobId: job.id,
        dataUrl: reader.result,
        name: file.name,
        size: file.size,
        createdAt: Date.now()
      };
      await putPhoto(photo);
      // also queue a sync op
      await addOutbox({
        opId: uuid(),
        type: 'ADD_PHOTO',
        jobId: job.id,
        photoId: photo.id,
        status: 'pending',
        createdAt: Date.now(),
        payload: { name: photo.name, size: photo.size }
      });
      await refreshQueueBanner();
      toast('Photo saved offline');
      renderPhotos(job);
    };
    reader.readAsDataURL(file);
  });
}

function renderSignature(job) {
  const panel = $('#tab-signature');
  panel.innerHTML = `
    <p style="font-size:13px;color:var(--cd-muted);margin-bottom:10px">Customer / tech signature</p>
    <canvas id="sigCanvas" width="400" height="180"></canvas>
    <div class="sig-actions">
      <button class="cd-btn ghost" id="btnClearSig">Clear</button>
      <button class="cd-btn primary" id="btnSaveSig">Save Signature</button>
    </div>
    ${job.signature ? '<p style="margin-top:12px;font-size:13px;color:#3dd68c">✓ Signature on file</p>' : ''}
  `;

  const canvas = $('#sigCanvas');
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#D9E0E8';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';

  let drawing = false;
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    const scaleX = canvas.width / r.width;
    const scaleY = canvas.height / r.height;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - r.left) * scaleX,
      y: (clientY - r.top) * scaleY
    };
  };

  const start = (e) => { e.preventDefault(); drawing = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
  const move = (e) => { if (!drawing) return; e.preventDefault(); const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
  const end = () => { drawing = false; };

  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('mouseleave', end);
  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', end);

  $('#btnClearSig').addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  });

  $('#btnSaveSig').addEventListener('click', async () => {
    const dataUrl = canvas.toDataURL('image/png');
    const j = await getJob(currentJobId);
    j.signature = dataUrl;
    j.updatedAt = Date.now();
    await putJob(j);
    await addOutbox({
      opId: uuid(),
      type: 'ADD_SIGNATURE',
      jobId: j.id,
      status: 'pending',
      createdAt: Date.now(),
      payload: { hasSignature: true }
    });
    await refreshQueueBanner();
    toast('Signature saved offline');
    renderSignature(j);
  });
}

// ---------- Complete job ----------
async function completeJob() {
  if (!currentJobId) return;
  const job = await getJob(currentJobId);
  if (!job) return;

  job.status = 'complete';
  job.syncStatus = 'pending';
  job.updatedAt = Date.now();
  await putJob(job);

  await addOutbox({
    opId: uuid(),
    type: 'COMPLETE_JOB',
    jobId: job.id,
    status: 'pending',
    createdAt: Date.now(),
    payload: {
      title: job.title,
      checklist: job.checklist,
      form: job.form,
      hasSignature: !!job.signature,
      completedAt: new Date().toISOString()
    }
  });

  await refreshQueueBanner();
  toast(isOnline ? 'Queued & will sync shortly' : 'Saved offline — will sync when online');
  showView('home');
  await renderJobList();

  if (isOnline) {
    const result = await processOutbox();
    if (result.processed) {
      toast(`Synced ${result.processed} item(s)`);
      await refreshQueueBanner();
      await renderJobList();
    }
  }
}

// ---------- Tabs ----------
$$('.cd-tabs .tab').forEach(tab => {
  tab.addEventListener('click', () => {
    $$('.cd-tabs .tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    $$('.tab-panel').forEach(p => p.classList.remove('active'));
    $(`#tab-${tab.dataset.tab}`).classList.add('active');
  });
});

// ---------- Event wiring ----------
$('#btnNewJob').addEventListener('click', createNewJob);
$('#btnSeed').addEventListener('click', seedDemo);
$('#btnBack').addEventListener('click', () => {
  showView('home');
  renderJobList();
});
$('#btnComplete').addEventListener('click', completeJob);
$('#btnForceSync').addEventListener('click', async () => {
  if (!navigator.onLine) {
    toast('Still offline');
    return;
  }
  toast('Syncing…');
  const result = await processOutbox();
  toast(result.processed ? `Synced ${result.processed}` : 'Nothing to sync');
  await refreshQueueBanner();
  await renderJobList();
});

// ---------- Boot ----------
(async function init() {
  updateNetUI(navigator.onLine);
  await renderJobList();
  await refreshQueueBanner();
  // Request persistent storage for better offline retention
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }
})();
