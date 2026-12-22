/**
 * PocketOffline — End-to-End Deployment & Vercel Serverless Verification
 * Verifies JSON configs, PWA assets, ES module imports, SW precache coverage,
 * Vercel serverless Express export (api/index.js), API responses, security headers,
 * SPA fallback, and complete offline DB + Seed + Sync + Backup lifecycle.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import 'fake-indexeddb/auto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..', '..');
const publicDir = path.join(root, 'public');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}: ${err.message}`);
    failed++;
  }
}

console.log('PocketOffline · End-to-End & Vercel Readiness Verification\n');

// 1. Config & JSON Validity
await test('package.json, vercel.json, manifest.webmanifest, metadata.json are valid JSON', () => {
  for (const rel of ['package.json', 'vercel.json', 'metadata.json', 'public/manifest.webmanifest']) {
    const raw = fs.readFileSync(path.join(root, rel), 'utf8');
    JSON.parse(raw);
  }
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.equal(vercel.outputDirectory, 'public');
  assert.ok(Array.isArray(vercel.rewrites) && vercel.rewrites.some((r) => r.destination === '/api/index.js'));
  assert.ok(Array.isArray(vercel.headers) && vercel.headers.some((h) => h.source === '/sw.js'));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.engines?.node, 'engines.node must be specified');
});

// 2. Service Worker Precache Completeness & Module Import Integrity
await test('All SW ASSETS exist on disk and every public JS file is precached', () => {
  const swText = fs.readFileSync(path.join(publicDir, 'sw.js'), 'utf8');
  const match = swText.match(/const ASSETS = \[([\s\S]*?)\];/);
  assert.ok(match, 'Could not find ASSETS array in sw.js');
  const assets = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(assets.length >= 20, `Expected >=20 assets, got ${assets.length}`);

  for (const asset of assets) {
    const filePath = asset === '/' ? path.join(publicDir, 'index.html') : path.join(publicDir, asset.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing SW precache asset: ${asset}`);
  }

  const walkJs = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) return walkJs(p);
    return ent.name.endsWith('.js') ? [p] : [];
  });
  for (const file of walkJs(path.join(publicDir, 'js'))) {
    const webPath = '/' + path.relative(publicDir, file).split(path.sep).join('/');
    assert.ok(assets.includes(webPath), `JS file not precached in sw.js: ${webPath}`);
  }
});

// 3. Relative ES module imports all resolve cleanly
await test('All relative ES module imports inside public/js resolve to existing files', () => {
  const walkJs = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) return walkJs(p);
    return ent.name.endsWith('.js') ? [p] : [];
  });
  for (const file of walkJs(path.join(publicDir, 'js'))) {
    const content = fs.readFileSync(file, 'utf8');
    const imports = [...content.matchAll(/from\s+['"](\.[^'"]+)['"]/g)].map((m) => m[1]);
    for (const rel of imports) {
      const target = path.resolve(path.dirname(file), rel);
      assert.ok(fs.existsSync(target), `Broken import "${rel}" in ${path.relative(root, file)}`);
    }
  }
});

// 4. Manifest icons exist and are valid PNG binaries
await test('Manifest icons exist and carry valid PNG signatures', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, 'manifest.webmanifest'), 'utf8'));
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const icon of manifest.icons || []) {
    const p = path.join(publicDir, icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(p), `Missing icon: ${icon.src}`);
    const buf = fs.readFileSync(p);
    assert.ok(buf.subarray(0, 8).equals(pngMagic), `Invalid PNG signature: ${icon.src}`);
  }
});

// 5. Documentation & Branding Check
await test('Required docs, GitHub template, author profile, and brand files exist', () => {
  for (const rel of [
    'README.md',
    'FAQ.md',
    'CONTRIBUTING.md',
    '.github/ISSUE_TEMPLATE/bug_report.md',
    'AUTHOR/ABOUT.md',
    'AUTHOR/PROFILE_KEYWORDS.md',
    'docs/ARCHITECTURE.md',
    'api/index.js',
    '.vercelignore'
  ]) {
    const full = path.join(root, rel);
    assert.ok(fs.existsSync(full) && fs.statSync(full).size > 0, `Missing or empty: ${rel}`);
  }
  const indexHtml = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="topbarTitle">PocketOffline<'), 'Topbar default title should be PocketOffline');
  assert.ok(indexHtml.includes('Cloud Dynasty'), 'Cloud Dynasty branding missing in index.html');
});

// 6. Full Offline Data Lifecycle (Seed -> CRUD -> Sync -> Backup -> Wipe)
await test('Offline DB + Seed + Sync + Backup round-trip succeeds end-to-end', async () => {
  const db = await import('../../public/js/db.js');
  const seed = await import('../../public/js/seed.js');
  const sync = await import('../../public/js/sync.js');
  const utils = await import('../../public/js/utils.js');

  await db.wipeAllData();
  await seed.seedDemoData();
  const jobs = await db.getAllJobs();
  const customers = await db.getAllCustomers();
  const techs = await db.getAllTechnicians();
  const invoices = await db.getAllInvoices();
  assert.ok(jobs.length >= 4, `Expected >=4 demo jobs, got ${jobs.length}`);
  assert.ok(customers.length >= 2, `Expected >=2 demo customers, got ${customers.length}`);
  assert.ok(techs.length >= 2, `Expected >=2 demo technicians, got ${techs.length}`);
  assert.ok(invoices.length >= 2, `Expected >=2 demo invoices, got ${invoices.length}`);

  // Recurring job idempotency
  const sample = { ...jobs[0], id: 'e2e-rec-1', recurrence: 'weekly', status: 'complete', nextRecurrenceSpawned: false, dueDate: '2026-12-22T10:00:00.000Z' };
  await db.putJob(sample);
  const spawned1 = await db.spawnNextRecurringJob(sample.id);
  const spawned2 = await db.spawnNextRecurringJob(sample.id);
  assert.ok(spawned1 && spawned1.id !== sample.id);
  assert.equal(spawned2, null);

  // Sync queue & processor
  const op = await sync.queueSyncOp({ type: 'job.update', jobId: sample.id, payload: { title: sample.title }, baseVersion: sample.version || 1 });
  assert.equal(op.status, 'pending');
  const result = await sync.processOutbox({
    transport: async () => ({ ok: true })
  });
  assert.ok(result.processed >= 1);

  // Export -> Validate -> Wipe -> Restore
  const backup = await db.exportBackup();
  assert.equal(db.validateBackupPayload(backup).ok, true);
  await db.wipeAllData();
  assert.equal((await db.getAllJobs()).length, 0);
  await db.importBackup(backup, { mode: 'replace' });
  assert.ok((await db.getAllJobs()).length >= 5);

  // Sanitization check
  assert.equal(utils.safeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(utils.safeHttpUrl('javascript:alert(1)'), '');
});

// 7. Vercel Serverless Entry Point (api/index.js) E2E HTTP Tests
await test('Vercel serverless handler (api/index.js) serves all routes and security headers', async () => {
  process.env.VERCEL = '1';
  const { default: app } = await import('../../api/index.js');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Health
    const rHealth = await fetch(`${base}/api/health`);
    assert.equal(rHealth.status, 200);
    assert.equal(rHealth.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(rHealth.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    const jHealth = await rHealth.json();
    assert.equal(jHealth.ok, true);
    assert.equal(jHealth.service, 'pocketoffline');

    // Sync status (unconfigured default)
    const saved = [process.env.JOBBER_CLIENT_ID, process.env.JOBBER_CLIENT_SECRET, process.env.JOBBER_API_URL];
    delete process.env.JOBBER_CLIENT_ID;
    delete process.env.JOBBER_CLIENT_SECRET;
    delete process.env.JOBBER_API_URL;
    const rStatus = await fetch(`${base}/api/sync/status`);
    assert.equal(rStatus.status, 200);
    const jStatus = await rStatus.json();
    assert.equal(jStatus.configured, false);
    assert.equal(jStatus.mode, 'local-outbox');

    // Sync push unconfigured -> 501
    const rPushUnconf = await fetch(`${base}/api/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ opId: '1', type: 'job.update' })
    });
    assert.equal(rPushUnconf.status, 501);

    // Sync push configured -> 400 on missing Idempotency-Key, 501 honest stub on valid payload
    process.env.JOBBER_CLIENT_ID = 'id';
    process.env.JOBBER_CLIENT_SECRET = 'sec';
    process.env.JOBBER_API_URL = 'https://example.invalid/graphql';
    const rPushBad = await fetch(`${base}/api/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ opId: '1', type: 'job.update' })
    });
    assert.equal(rPushBad.status, 400);

    const rPushStub = await fetch(`${base}/api/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'k-1' },
      body: JSON.stringify({ opId: '1', type: 'job.update' })
    });
    assert.equal(rPushStub.status, 501);

    // Restore env
    if (saved[0] !== undefined) process.env.JOBBER_CLIENT_ID = saved[0]; else delete process.env.JOBBER_CLIENT_ID;
    if (saved[1] !== undefined) process.env.JOBBER_CLIENT_SECRET = saved[1]; else delete process.env.JOBBER_CLIENT_SECRET;
    if (saved[2] !== undefined) process.env.JOBBER_API_URL = saved[2]; else delete process.env.JOBBER_API_URL;

    // Unknown API route -> 404 JSON
    const rApi404 = await fetch(`${base}/api/does-not-exist`);
    assert.equal(rApi404.status, 404);
    const jApi404 = await rApi404.json();
    assert.equal(jApi404.ok, false);

    // SPA fallback -> 200 index.html
    const rSpa = await fetch(`${base}/some/client/route`);
    assert.equal(rSpa.status, 200);
    const html = await rSpa.text();
    assert.ok(html.includes('PocketOffline'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    delete process.env.VERCEL;
  }
});

console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
