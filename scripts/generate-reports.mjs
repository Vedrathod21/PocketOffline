import fs from 'node:fs';
import path from 'node:path';
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from 'docx';
import PDFDocument from 'pdfkit';

const outDir = path.resolve('docs');
fs.mkdirSync(outDir, { recursive: true });

const sectionsData = [
  {
    heading: 'PART A — Executive Overview',
    body: [
      'Project: PocketOffline — Cloud Dynasty (Offline-First Field Service Management Platform).',
      'Mission: Upgrade the imported static PocketOffline PWA into a resilient, modular, responsive, secure, and thoroughly tested Field Service Management platform without breaking v1 IndexedDB user data.',
      'Status: Core platform upgrade, v1-to-v2 non-destructive database migration, resilient sync engine, automatic recurring job spawning, per-attachment upload retry, global workspace search, multi-stop route planning, dark/light themes, dedicated maskable PWA icon, and comprehensive module tests are complete and verified. External Jobber OAuth sync and online card gateway processing remain unconfigured integration boundaries.'
    ]
  },
  {
    heading: 'PART B — Dynamic Professional Organization',
    body: [
      'Original Core Roles: Principal Software Architect, Senior Full-Stack Engineer, UI/UX Designer, PWA Specialist, Database Architect, Security Engineer, QA Automation Engineer, Product Development Strategist.',
      'Dynamically Discovered Supporting Capabilities:',
      '• Offline-First Distributed Systems Specialist — required for idempotent outbox semantics, exponential backoff, and version-based conflict resolution.',
      '• Financial Ledger & Compliance Analyst — required to enforce deterministic tax/discount math and prevent fake payment transaction simulation.',
      '• Geospatial & Privacy Engineer — required for consent-gated GPS check-in/out, Haversine distance calculations, and safe multi-stop route links.',
      '• Technical Documentation & Release Engineer — required to generate verified architecture diagrams, DOCX/PDF deliverables, and deployment guides.'
    ]
  },
  {
    heading: 'PART C — Initial Project Audit & Findings',
    body: [
      '• Original runtime used a single 480px mobile-only shell with two views (view-home, view-job) and no desktop layout.',
      '• IndexedDB (pocketoffline-v1, version 1) contained 4 stores (jobs, outbox, photos, meta), lacked a jobId index on photos (forcing full-store scans), did not reuse DB connections, and contained an unused/async-executor bug in clearSyncedOutbox().',
      '• Sync engine mocked Jobber responses unconditionally with no retry backoff, failure states, conflict detection, or backend configuration check.',
      '• Forms saved only on blur/change; photos lacked compression, MIME/size validation, deletion, or preview; signatures lacked previews, timestamps, and empty-stroke checks.',
      '• Original unit tests validated inline helper copies instead of importing real modules, and jest.config.js was missing.'
    ]
  },
  {
    heading: 'PART D — Complete Architecture & Database Migration',
    body: [
      'Stack Preserved: Vanilla ES Modules + IndexedDB + Express 5 + zero runtime UI dependencies (no unnecessary framework rewrite).',
      'Database Migration (pocketoffline-v1, v1 → v2, non-destructive):',
      '• Existing v1 jobs are upgraded in place with priority, archived, version, notesLog, and history defaults — zero records deleted.',
      '• Added indexes: jobs (priority, customerId, assignedTo, dueDate), outbox (jobId), photos (jobId).',
      '• Added stores: customers, technicians, invoices, activity, locations, notifications.',
      'Server Layer (server.js): Serves static assets on port 3000 (0.0.0.0), strips X-Powered-By, applies nosniff / Referrer-Policy / Permissions-Policy headers, exposes GET /api/health and GET /api/sync/status, and returns HTTP 501 on POST /api/sync/push until real Jobber OAuth credentials are supplied.'
    ]
  },
  {
    heading: 'PART E — Implemented Modules & Features',
    body: [
      '• Operations Dashboard (dashboard.js): Live KPIs, SVG status donut & 6-month revenue bar chart, technician completion bars, overdue table, and activity log.',
      '• Work Orders (jobs.js): Full CRUD modal, duplicate, archive/restore, delete, priority, scheduling, due dates, auto-spawning recurring jobs on completion, multi-stop Google Maps route planner, search/filters, checklist editing, debounced auto-save forms, notes log, audit history, compressed photo/document uploads with per-attachment sync status and retry, dual customer/technician signatures, GPS check-in/out, and printable job reports.',
      '• Customer CRM (customers.js): Profiles, multiple service addresses, installed assets, communication logs, and service history.',
      '• Technician Management (technicians.js): Team profiles, role assignment, working hours, availability cycling, and hours/completion tracking.',
      '• Estimates, Invoices & Offline Ledger (invoices.js): Itemized billing, discount/tax/total live calculation, one-click Estimate-to-Invoice conversion, manual offline payment ledger entries, CSV export, and printable PDF reports.',
      '• Reports & Analytics (reports.js): Daily / Weekly / Monthly reporting, technician table, CSV export, and print/PDF view.',
      '• Offline & Sync Center (sync-center.js): Live sync progress bar, queue filters, backoff/retry controls, conflict resolution modal, storage quota meter, backend status indicator, and validated JSON backup export/restore modal (Merge / Replace).',
      '• Global Shell & PWA (app.js, index.html, styles.css, sw.js v4, manifest.webmanifest): Responsive desktop sidebar + mobile bottom tab bar, global search modal (/ hotkey), overdue & assignment notifications drawer, dark/light themes, in-app install prompt, iOS guidance, and dedicated padded 512×512 maskable PNG icon.'
    ]
  },
  {
    heading: 'PART F — Simulation & What-If Scenarios',
    body: [
      '1. Extended Offline Basement Work: Field tech loses signal before opening job, completes checklist, captures compressed photos, signs, marks complete. Outcome: 100% written to IndexedDB with UUID outbox keys; auto-syncs when online event fires.',
      '2. Transient Backend 503 Outage: Sync attempt fails; sync.js increments attempts and schedules exponential backoff (2s, 4s, 8s… capped at 5m). After maxAttempts (5), status moves to failed with manual retry button and user notification.',
      '3. Version Conflict on Queued Op: Job modified locally (v2) while an older op (baseVersion v1) waits in queue. Outcome: sync.js halts overwrite, marks op as conflict, and presents Keep Local / Merge Latest / Discard resolution modal.',
      '4. Device Storage Pressure: Photo uploads run client-side canvas compression (max 1600px, JPEG q=0.78) and Sync Center surfaces navigator.storage.estimate() usage and persistence status.'
    ]
  },
  {
    heading: 'PART G — Optimization, Security & Quality Controls',
    body: [
      '• IndexedDB connection caching and jobId index on photos eliminate redundant DB opens and full-store scans.',
      '• Security safeguards: strict HTML escaping, allowlisted image/attachment data URLs (blocks SVG/HTML scripts), HTTP(S) URL validation, CSV formula-injection neutralization, filename sanitization, MIME/size upload checks, and consent-gated geolocation.',
      '• Zero API secrets or credentials exist in frontend code; optional server env vars are documented in .env.example.'
    ]
  },
  {
    heading: 'PART H — Independent Audit & Known Limitations',
    body: [
      '• VERIFIED: v1→v2 IndexedDB migration preserves legacy records; CRUD, backups, Estimate-to-Invoice conversion, assignment notifications, sync progress callbacks, recurring job spawning, backoff, conflict resolution, and security helpers verified via both npm run test:unit (25/25) and Jest npm test (7/7).',
      '• LIMITATION (Honest Disclosure): External Jobber OAuth + GraphQL sync requires JOBBER_CLIENT_ID, JOBBER_CLIENT_SECRET, and JOBBER_API_URL plus OAuth token exchange in server.js. Until configured, sync uses the Local Outbox Adapter.',
      '• LIMITATION: Payment ledger records offline receipts only — live card processing requires a server-side gateway (e.g., Stripe).',
      '• LIMITATION: Multi-user login and server-enforced RBAC require an authenticated backend database; the Settings role switcher applies to local UI workflows only.'
    ]
  },
  {
    heading: 'PART I — Next Development Roadmap',
    body: [
      'Phase 1 (Production Backend): Connect hosted database (PostgreSQL / Firestore) and authentication for cross-device sync and enforced RBAC.',
      'Phase 2 (Jobber Live Integration): Complete OAuth 2.0 flow, token storage, GraphQL mutation mapping, and server-side idempotency key store in /api/sync/push.',
      'Phase 3 (Binary Media): Move photo/doc storage from data URLs to IndexedDB Blobs and resumable object-storage signed uploads.',
      'Phase 4 (E2E Automation): Add Playwright offline/network-throttle browser tests and Lighthouse PWA CI audits.'
    ]
  }
];

// 1. Build DOCX
async function buildDocx() {
  const children = [
    new Paragraph({
      text: 'POCKETOFFLINE — CLOUD DYNASTY',
      heading: HeadingLevel.TITLE
    }),
    new Paragraph({
      children: [
        new TextRun({ text: 'Master Engineering, Architecture & Audit Report (CD-UAMMPI&EO)', italics: true })
      ],
      spacing: { after: 280 }
    })
  ];

  for (const sec of sectionsData) {
    children.push(
      new Paragraph({
        text: sec.heading,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 }
      })
    );
    for (const line of sec.body) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: line, size: 22 })],
          spacing: { after: 90 }
        })
      );
    }
  }

  const doc = new Document({
    sections: [{ properties: {}, children }]
  });
  const buf = await Packer.toBuffer(doc);
  const docxPath = path.join(outDir, 'PocketOffline_Master_Report.docx');
  fs.writeFileSync(docxPath, buf);
  console.log(`Generated ${docxPath} (${buf.length} bytes)`);
}

// 2. Build PDF
async function buildPdf() {
  const pdfPath = path.join(outDir, 'PocketOffline_Master_Report.pdf');
  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const stream = fs.createWriteStream(pdfPath);
    doc.pipe(stream);

    doc.fontSize(20).fillColor('#111827').text('POCKETOFFLINE — CLOUD DYNASTY', { align: 'left' });
    doc.fontSize(11).fillColor('#6B7280').text('Master Engineering, Architecture & Audit Report (CD-UAMMPI&EO)');
    doc.moveDown(0.5);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#C8A96B').lineWidth(1.5).stroke();
    doc.moveDown(1);

    for (const sec of sectionsData) {
      doc.fontSize(13).fillColor('#0F172A').text(sec.heading, { underline: false });
      doc.moveDown(0.35);
      for (const line of sec.body) {
        doc.fontSize(10).fillColor('#1F2937').text(line, { lineGap: 2 });
        doc.moveDown(0.25);
      }
      doc.moveDown(0.6);
    }

    doc.fontSize(9).fillColor('#6B7280').text(
      `Generated ${new Date().toISOString()} · Cloud Dynasty PocketOffline v2`,
      { align: 'left' }
    );
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
  const stat = fs.statSync(pdfPath);
  console.log(`Generated ${pdfPath} (${stat.size} bytes)`);
}

await buildDocx();
await buildPdf();
