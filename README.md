# PocketOffline · Cloud Dynasty

**Offline-first micro-FSM companion** for field-service teams.

Work orders · Checklists · Forms · Photos · Signatures  
→ Syncs to Jobber (or any FSM) when connectivity returns.

> **Tagline:** Work orders that never wait for signal.  
> **Brand:** Cloud Dynasty — Beyond Boundaries. Beyond Time.

---

## Problem

Small/mid field-service crews working in basements, rural sites, or mechanical rooms often lose the ability to complete checklists, capture photos, or collect signatures. Jobber’s native offline support has improved (notes, some forms, timers) but still has gaps around robust photo/signature queues, full checklist workflows, and guaranteed outbox semantics for teams that cannot move to heavier suites.

PocketOffline fills that gap as a lightweight **companion** (not a full FSM replacement).

---

## Features

| Capability | Offline | Sync behaviour |
|---|---|---|
| Create / open work orders | ✓ | Local-first |
| Interactive checklists | ✓ | Queued on complete |
| Structured forms | ✓ | Queued on complete |
| Photo capture (camera / gallery) | ✓ | Outbox + media reference |
| Signature pad | ✓ | Stored + queued |
| Pending queue indicator | ✓ | Visible always |
| Auto-sync on reconnect | ✓ | Idempotent ops |
| Manual “Sync Now” | ✓ | — |
| PWA installable | ✓ | App-shell cached |

---

## Architecture (Offline-First)

```
UI  ──writes──►  IndexedDB (jobs, photos, outbox)
                      │
                      │  online event / manual
                      ▼
                 Sync Engine  ──►  Mock Jobber endpoint
                                   (replace with real GraphQL + OAuth)
```

- **App shell** cached by Service Worker.
- **Source of truth** for UI is always IndexedDB.
- **Outbox** pattern with client-generated UUIDs (idempotent).
- Photos stored as dataURLs (demo); production should use Blob + resumable upload.
- Persistent storage requested via `navigator.storage.persist()`.

---

## Quick Start

```bash
# From the pocketoffline directory
npx serve public -p 4173
# Open http://localhost:4173
```

Or any static server. No build step required.

**Demo flow**
1. Click **Load Demo Jobs**.
2. Open a job → complete checklist items, fill form, add photo, sign.
3. Tap **Mark Complete & Queue Sync**.
4. Toggle airplane mode / DevTools offline → create more work → go online → watch auto-sync.

---

## Tests

```bash
node tests/unit/outbox.test.js
node tests/unit/idb.test.js
```

---

## Jobber Integration (Production Path)

1. Register an app in the [Jobber Developer Portal](https://developer.getjobber.com).
2. Implement OAuth 2.0 (authorization code flow).
3. Replace `sendToJobber()` in `js/sync.js` with GraphQL mutations against `https://api.getjobber.com/api/graphql`.
4. Map PocketOffline ops → Jobber notes / custom fields / job forms / attachments.
5. Use webhooks for server→client delta if desired.

Current demo uses a pure client-side mock so the entire experience works without credentials.

---

## Branding

Full Cloud Dynasty visual system applied:

- **Palette:** Infinite Black `#030509`, Midnight Navy, Cloud Silver, Dynasty Gold `#C8A96B`, Cosmic Blue, Nebula Violet.
- **Typography:** Cormorant Garamond (headings), Instrument Serif, Manrope, IBM Plex Mono, Space Grotesk.
- **UI:** Midnight glass surfaces, metallic gold primary actions, refined micro-labels.

---

## File Map

```
public/
  index.html          # Shell
  styles.css          # Cloud Dynasty tokens + components
  manifest.webmanifest
  sw.js               # Service worker
  icons/
  js/
    app.js            # UI + orchestration
    db.js             # IndexedDB layer
    sync.js           # Outbox processor
tests/unit/
  outbox.test.js
  idb.test.js
```

---

## License

MIT · Built under Infinity Dynasty / Aero Nexus operational libraries  
Cloud Dynasty branding architecture applied throughout.
