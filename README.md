# 🚀 PocketOffline — Cloud Dynasty

> **Beyond Boundaries, Beyond Time.**  
> **Built on Vision, United by Purpose, Defined by Infinity.**

---

## 📌 What is this project?

**PocketOffline** is an offline-first Progressive Web App (PWA) and micro Field Service Management (FSM) platform branded under the **Cloud Dynasty** design architecture. It helps field technicians, dispatchers, and developers create, manage, and complete work orders, checklists, customer profiles, photos, signatures, and offline billing records reliably — even with zero network signal — while queueing changes locally for resilient synchronization when connectivity returns.

---

## 🎯 Problem Statement

Many users and developers working in field service face challenges such as:

- **Unreliable connectivity** in basements, rural sites, mechanical rooms, and underground facilities that disrupts cloud-only apps.
- **Lost field evidence** when checklists, inspection forms, site photos, or customer signatures fail to save offline.
- **Fragile sync pipelines** lacking idempotent outbox queueing, retry backoff, and version-conflict detection.
- **Heavy enterprise suites** that add unnecessary complexity and build friction for small-to-mid-sized teams.
- **Inconsistent brand identity** across operational tools, documentation, and mobile touch interfaces.

PocketOffline solves these gaps with a lightweight, local-first architecture where IndexedDB is always the source of truth.

---

## ✨ Features

- **Offline-First Work Orders** — Create, edit, filter, prioritize, duplicate, archive, and complete work orders with zero signal (including recurring job spawning).
- **Interactive Checklists & Structured Forms** — Track completion state with debounced local auto-save.
- **Photos & Document Attachments** — Client-side image compression (up to 1600px JPEG), safe type/size validation (12 MB cap), preview lightbox, safe download, and per-attachment sync status.
- **Dual Signature Pads** — Capture customer and technician signatures with signer name, timestamp, empty-stroke validation, and print-ready previews.
- **Consent-Gated GPS Check-In / Out** — Optional coordinates saved locally with Haversine distance calculation and multi-stop Google Maps route links.
- **Customer CRM & Technician Roster** — Manage customer addresses, installed assets, communication logs, service history, team schedules, availability, and local UI workflow roles.
- **Estimates, Invoices & Offline Payment Ledger** — Dynamic line items, discount/tax calculation, one-click Estimate → Invoice conversion, manual payment entries, CSV export, and printable PDF reports.
- **Resilient Sync Queue & Backups** — Outbox queue with UUID idempotency keys, exponential retry backoff (capped at 5 min), version conflict resolver, live sync progress bar, storage quota indicator, and validated JSON backup export/restore (`merge` or `replace`).
- **Cloud Dynasty Design System** — Full Celestial Sovereignty palette (`#030509` Infinite Black, `#080F1D` Midnight Navy, `#C8A96B` Dynasty Gold, `#D9E0E8` Cloud Silver, `#F4F3EF` Eternal Ivory, `#AAB7C8` Royal Platinum, `#315D91` Cosmic Blue, `#6550A0` Nebula Violet), dual **Infinite Black / Light Realm** themes, original geometric emblem, and a dedicated **Dynasty Brand** architecture view.
- **Installable PWA** — Precached app shell via Service Worker (`pocketoffline-shell-v6`), manifest shortcuts, maskable icon, and Background Sync relay.

---

## 🛠️ Tech Stack

- **Frontend:** Vanilla HTML5, CSS3 (semantic custom properties, responsive grid, print stylesheet), JavaScript ES Modules (zero frontend framework or bundler required)
- **Typography:** Cormorant Garamond, Instrument Serif, Manrope, Space Grotesk, IBM Plex Mono
- **Storage:** IndexedDB (`pocketoffline-v1`, non-destructive v1 → v2 schema migration) + `localStorage` for theme pre-hydration
- **Offline & PWA:** Service Worker (stale-while-revalidate shell caching, Background Sync API hook), Web App Manifest
- **Backend Server:** Node.js (22+) with Express 5 (`server.js`) providing static serving, security headers, `/api/health`, `/api/sync/status`, and the unconfigured `/api/sync/push` adapter stub
- **Charts & Exports:** Zero-dependency inline SVG charts, formula-safe CSV export, browser Print-to-PDF stylesheets, plus `docx` and `pdfkit` report generators
- **Testing:** Standalone Node.js assertion suites + Jest 29 with `fake-indexeddb`

---

## 📥 Installation

```bash
# 1. Clone the repository
git clone https://github.com/Vedrathod21/PocketOffline.git
cd PocketOffline

# 2. Install dependencies
npm install

# 3. Copy environment template (optional — no secrets required for local mode)
cp .env.example .env

# 4. Start the local server on port 3000
npm start
```

Open `http://localhost:3000` in your browser.

---

## 🚀 How to Use

1. **Explore with Demo Data** — Click **Load Demo Workspace** on the **PocketOffline** home view (or in **Settings**) to populate realistic customers, technicians, work orders, estimates, and invoices.
2. **Run a Work Order Offline** — Open any work order, update its checklist and form, attach compressed photos/documents, capture customer & technician signatures, and mark it complete.
3. **Inspect Sync Resilience** — Toggle DevTools **Offline** mode, make edits, then open **Sync Queue** to review queued outbox operations, retry backoff, conflict resolution, and JSON backup/restore.
4. **Switch Themes & Brand View** — Toggle between **Infinite Black** and **The Light Realm** from the top bar or visit **Dynasty Brand** to inspect the Seven Pillars, color tokens, gradients, and typography specimens.
5. **Run Automated Tests** — Execute:
   ```bash
   npm run test:unit
   npm test
   ```

> **Integration Note:** Local outbox mode works out of the box without external credentials. Live Jobber OAuth 2.0 / GraphQL synchronization (`POST /api/sync/push`) returns HTTP `501` until `JOBBER_CLIENT_ID`, `JOBBER_CLIENT_SECRET`, and `JOBBER_API_URL` are configured on the server. Billing operates as an offline manual payment ledger (no live card processing). Role switching controls client-side UI workflows only.

---

## 🏗️ Project Architecture

The project follows a modular offline-first architecture:

- **Input Layer:** Responsive HTML5 shell (`public/index.html`), mobile bottom navigation, global search (`/`), touch signature canvases, camera/file upload pickers, consent-gated GPS capture, and form inputs across modular views (`public/js/views/*`).
- **Processing Layer:** Validation, HTML/URL/CSV sanitization, canvas image compression, currency/distance/tax utilities (`public/js/utils.js`), state/theme/modal orchestration (`public/js/store.js`), and Service Worker caching/sync relay (`public/sw.js`).
- **Logic Layer:** Versioned IndexedDB persistence (`public/js/db.js`, v1 → v2 non-destructive migrations, recurring jobs, backup validation), resilient outbox sync engine (`public/js/sync.js`, idempotency keys, exponential backoff, conflict detection), and Express 5 server endpoints (`server.js`).
- **Output Layer:** Real-time DOM views (`PocketOffline`, Work Orders, Customers, Technicians, Billing, Reports, Sync Queue, Dynasty Brand, Settings), inline SVG analytics (`public/js/charts.js`), formula-safe CSV downloads, JSON backup archives, printable PDF reports, and generated DOCX/PDF documentation (`docs/`).

Detailed Mermaid architecture diagrams live in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## 💡 Why use this project?

- **True Local-First Reliability:** Works immediately offline with zero blank screens or lost field notes.
- **Zero-Build Simplicity:** Clean ES Modules and semantic CSS run directly with Node.js/Express — easy to audit, learn from, and extend.
- **Security by Default:** Strict HTML escaping, safe URL/data-URI guards, SVG upload blocking, CSV formula neutralization, security headers, and zero hardcoded API secrets.
- **Non-Destructive Data Safety:** Versioned IndexedDB migrations preserve existing user records, paired with validated JSON backup/restore.
- **Cohesive Visual Identity:** Built with the **Cloud Dynasty** design system for both dark-room and bright-outdoor legibility.

---

## ❓ Frequently Asked Questions (FAQ)

### What is this project?
PocketOffline is an offline-first Field Service Management PWA built under Cloud Dynasty so field teams can complete work orders, checklists, photos, signatures, and local billing even without internet connectivity.

### Is this project free?
Yes. PocketOffline is released under the **MIT License** and is free to use, study, modify, and self-host.

### How can I install it?
Clone the repo, run `npm install`, then run `npm start` and open `http://localhost:3000`. You can also install it to your home screen or desktop directly from your browser as a PWA.

### Can developers contribute?
Yes! Contributions, bug reports, tests, and documentation improvements are welcome. See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the workflow.

### Is it suitable for beginners?
Yes. Because it uses vanilla JavaScript ES Modules, clean CSS variables, and a compact Express server without heavy build tooling, beginners can read and understand every module easily.

For more answers, see [`FAQ.md`](FAQ.md).

---

## 🤝 Contributing

Contributions are welcome! Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a Pull Request, and follow the repository's coding and testing conventions (`npm run test:unit` and `npm test`).

---

## 🐛 Issues and Feedback

Found a bug or want to suggest an improvement? Open an issue using the structured template at [`.github/ISSUE_TEMPLATE/bug_report.md`](.github/ISSUE_TEMPLATE/bug_report.md).

---

## 📄 License

Distributed under the **MIT License**. See `package.json` for project metadata.

Author profile: [`AUTHOR/ABOUT.md`](AUTHOR/ABOUT.md) · Repository: [github.com/Vedrathod21/PocketOffline](https://github.com/Vedrathod21/PocketOffline)

---

## ⭐ Support

If PocketOffline helps you learn, build, or ship offline-first software:

- Star the repository on GitHub.
- Share feedback or open an issue with ideas and bug reports.
- Connect with the author via [`AUTHOR/ABOUT.md`](AUTHOR/ABOUT.md).
