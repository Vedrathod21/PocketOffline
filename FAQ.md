# Frequently Asked Questions (FAQ) — PocketOffline

---

## General Questions

### What is PocketOffline?
PocketOffline is an offline-first Progressive Web App (PWA) for Field Service Management (FSM), designed under the **Cloud Dynasty** brand architecture. It lets teams manage work orders, checklists, forms, photos, document attachments, dual signatures, customers, technicians, and offline billing ledgers even when no internet connection is available.

### Why was this project created?
Field crews regularly work in basements, rural sites, underground vaults, and mechanical rooms where mobile signal drops. PocketOffline was created to ensure work never stops due to connectivity loss — keeping IndexedDB as the primary source of truth with an idempotent outbox queue ready for future backend sync.

### Who can use this project?
- **Small & mid-sized field teams** needing a reliable offline work-order companion.
- **Technicians & dispatchers** looking for checklists, photo compression, signatures, route links, and printable job reports.
- **Developers & learners** studying offline-first PWAs, IndexedDB migrations, outbox sync engines, client-side security safeguards, and modular vanilla ES Modules.

---

## Installation Questions

### How do I install this project?
1. Clone the repository:
   ```bash
   git clone https://github.com/Vedrathod21/PocketOffline.git
   cd PocketOffline
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server:
   ```bash
   npm start
   ```
4. Open `http://localhost:3000` in a modern browser.

To install as an app on mobile or desktop, use the browser’s **Install App** prompt (or **Share → Add to Home Screen** on iOS Safari).

### What are the requirements?
- **Node.js** 18+ (tested on Node.js 22) and `npm` for running the Express 5 server and tests.
- **Modern browser** with IndexedDB and Service Worker support (Chrome, Edge, Safari, Firefox).
- **No external database or API keys** are required for full local/offline operation.

---

## Technical Questions

### Which technologies are used?
- **Frontend:** Vanilla HTML5, CSS3 custom properties (dark & light themes), JavaScript ES Modules
- **Fonts:** Cormorant Garamond, Instrument Serif, Manrope, Space Grotesk, IBM Plex Mono
- **Persistence:** IndexedDB (`pocketoffline-v1`, non-destructive v1 → v2 migrations) and `localStorage` for theme pre-hydration
- **Offline Runtime:** Service Worker (`pocketoffline-shell-v6`) + Web App Manifest
- **Server:** Node.js + Express 5 (`server.js`)
- **Testing:** Standalone Node.js unit scripts + Jest 29 with `fake-indexeddb`
- **Documentation & Reports:** Inline SVG charts, print CSS, CSV export, `docx`, and `pdfkit`

### Can I modify the source code?
Yes. PocketOffline is licensed under the **MIT License**. You are free to fork, customize the branding tokens in `public/styles.css` and `public/js/brand.js`, add views under `public/js/views/`, and extend server routes in `server.js`.

### Does it support APIs?
Yes — with clear boundaries:
- **Included endpoints:** `GET /api/health` and `GET /api/sync/status` (honestly reports local-outbox mode when external credentials are absent).
- **Production sync stub:** `POST /api/sync/push` is scaffolded and returns HTTP `501` until external credentials (`JOBBER_CLIENT_ID`, `JOBBER_CLIENT_SECRET`, `JOBBER_API_URL`) and OAuth 2.0 token exchange are configured on the server.
- **Billing:** Works as a manual offline payment ledger; no live payment gateway is connected.
- **Security rule:** Never place API secrets or OAuth client secrets in `public/` frontend files.

---

## Contribution Questions

### How can I contribute?
Fork the repository, create a feature branch, make your changes following existing conventions, verify with `npm run test:unit` and `npm test`, and open a Pull Request. Full steps are documented in [`CONTRIBUTING.md`](CONTRIBUTING.md).

### How can I report bugs?
Open a GitHub Issue using [`.github/ISSUE_TEMPLATE/bug_report.md`](.github/ISSUE_TEMPLATE/bug_report.md) and include reproduction steps, expected vs. actual behavior, environment details, and any relevant console logs or screenshots.

---

## Support

- **Documentation:** [`README.md`](README.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **Author & Contact:** [`AUTHOR/ABOUT.md`](AUTHOR/ABOUT.md)
- **GitHub:** [https://github.com/Vedrathod21/PocketOffline](https://github.com/Vedrathod21/PocketOffline)
