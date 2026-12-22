# PocketOffline v2 — Cloud Dynasty Architecture & Knowledge Graph

## 1. System Architecture Diagram

```mermaid
flowchart TB
  subgraph Client["Browser / Installable PWA"]
    UI["Modular Views\nDashboard · Jobs · CRM · Team · Billing · Reports · Sync · Settings"]
    Store["store.js\nState · RBAC UI · Theme · Modals · Print"]
    Utils["utils.js\nSanitization · Compression · Finance · Geo"]
    Sync["sync.js\nOutbox · Backoff · Conflict Resolver"]
    DB["db.js\nIndexedDB pocketoffline-v1 (v2)\n10 Object Stores"]
    SW["sw.js (v3)\nApp Shell Cache · Background Sync Relay"]
  end

  subgraph Server["Node.js / Express 5"]
    API_H["GET /api/health"]
    API_S["GET /api/sync/status"]
    API_P["POST /api/sync/push (501 until OAuth configured)"]
    Static["express.static(public/)"]
  end

  subgraph External["Optional External Services (Not Active in Local Mode)"]
    Jobber["Jobber GraphQL API\n(Requires OAuth Credentials)"]
    Maps["Google Maps Directions URL"]
    Pay["Payment Gateway\n(Requires Backend Integration)"]
  end

  UI --> Store
  UI --> Utils
  UI --> DB
  UI --> Sync
  Sync --> DB
  SW --> UI
  UI --> Maps
  Sync --> API_S
  Sync --> API_P
  API_P -.-> Jobber
  Static --> Client
  UI -.-> Pay
```

## 2. Project Knowledge Graph (Roles → Capabilities → Modules → Verification)

```mermaid
graph LR
  P1["Principal Architect"] --> M1["db.js (v1→v2 Migration)"]
  P2["Offline Systems Engineer"] --> M2["sync.js (Backoff & Conflicts)"]
  P3["Full-Stack / UI Engineer"] --> M3["views/*.js + styles.css"]
  P4["PWA Specialist"] --> M4["sw.js + manifest + maskable icon"]
  P5["Security Engineer"] --> M5["utils.js + server.js Headers"]
  P6["QA Automation Engineer"] --> T1["tests/unit/v2.test.js"]
  M1 --> T1
  M2 --> T1
  M5 --> T1
  M1 --> D1["Dashboard & Reports"]
  M1 --> D2["Jobs, CRM & Team"]
  M2 --> D3["Sync Center & Backup"]
  M3 --> D4["Billing Ledger & PDF Print"]
```

## 3. Sync Operation Lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending: Queue Op (UUID idempotency key)
  pending --> syncing: Online & Backoff Due
  syncing --> synced: Adapter / Endpoint 200 OK
  syncing --> pending: Transient Error (Exponential Backoff)
  syncing --> failed: Max Attempts Reached
  syncing --> conflict: baseVersion < Local Version
  failed --> pending: Manual Retry
  conflict --> pending: Keep Local / Merge
  conflict --> [*]: Discard
  synced --> [*]: Clear Synced History
```
