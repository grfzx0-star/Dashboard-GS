Dashboard-GS — Project Overview

1. Project Purpose

Dashboard-GS is a local-first Progressive Web Application (PWA) designed to provide a personal workspace for:

- AI research and intelligence.
- Project management and tracking.
- Technical research.
- Evidence collection and verification.
- Governance and activity monitoring.

The application is designed for a single user and prioritizes local data ownership.

2. Core Principles

Principle| Description
Local-first| Application data is stored locally.
Personal workspace| Single-user operating model.
Offline-oriented| Designed to work without mandatory cloud services.
Evidence-driven| Verification states must distinguish evidence from assumptions.
Governance-aware| Project status and authorization must remain distinguishable.
Transparency| Demo data must never be presented as verified evidence.

3. Application Modules

The module list below separates what the code implements from what is only planned.
The implemented set is the `TABS` array in `src/App.jsx`
(`['overview', 'projects', 'evidence', 'tasks', 'research', 'aiNews', 'reports', 'settings']`).

Implemented (reachable tabs):

1. Overview
2. AI News
3. Projects
4. Technical Research
5. Evidence & Verification
6. Tasks & Activity
7. Reports — per-project summary, verification-state counters, CSV/JSON export
   (`src/reports.js` + `src/tabs/ReportsTab.jsx`)
8. Settings

Planned only — the labels exist in `src/i18n.js` and resolve to the
"coming soon" state; there is no module implementation:

9. Favorites
10. Governance

4. Technology and Data Architecture

Frontend

- React 18 (`react`, `react-dom`)
- JavaScript / JSX (Vite 6, `@vitejs/plugin-react`)
- Plain CSS (`src/styles.css`)

Declared in `package.json`. `lucide-react` and `Recharts` are referenced by earlier
design notes but are **not** installed dependencies and must not be assumed present.

Build and test tooling (devDependencies): `vite@6.4.6`, `vitest@4.1.12`,
`@vitejs/plugin-react@5.2.0`, `fake-indexeddb@6.0.0`.

Local persistence

The application uses IndexedDB.

Parameter| Value
Database| "DashboardGS_DIMA_DB"
Database version| "2"
Object store| "workspace_state"
State key| "primary_snapshot"
Schema version| "3"

The constants live in `src/db.js` (`DB_NAME`, `DB_VERSION = 2`,
`SCHEMA_VERSION = 3`). A migration pipeline is implemented: `migrateSnapshot()`
raises a stored v2 snapshot to the current schema, and `migrateLegacyNews()` maps
the legacy `research` collection to `newsItems`. Both are covered by tests in
`src/db.test.js`.

Data model

The application distinguishes the following verification states:

- "VERIFIED"
- "PENDING_VERIFICATION"
- "ASSUMPTION"
- "DEMO_DATA"

These states must not be treated as interchangeable.

5. Internationalization

The application is designed to support:

- English (EN)
- German (DE)
- Arabic (AR)

Arabic support includes right-to-left (RTL) layout considerations.

6. Security and Data Handling

The intended architecture is local-first:

- No mandatory user accounts.
- No required cloud backend.
- No analytics or telemetry in the defined architecture.
- Local persistence through IndexedDB.
- CSV export includes protection against formula injection.

Project separation through "projectId" provides logical separation only. It must not be represented as encryption or physical security isolation.

7. Demo Data Policy

Initial project records are demonstration data.

All demonstration records must retain the "DEMO_DATA" classification until independently verified.

Demo records are not proof of project completion, successful testing, or authorization.

8. Build and Verification Policy

The initial delivery objective is:

Build and verify only.

The following activities are outside the initial authorization:

- Production deployment.
- Publishing or releasing the application.
- Unapproved Git commits or pushes.
- Unapproved modifications to project data.

Build success, test success, and functional verification must be documented separately.

9. Current Documentation Limitations

This document describes the intended architecture and project scope.

It does not independently establish:

- Successful production deployment.
- Complete implementation of every module.
- Passing test results.
- Security certification.
- Actual repository visibility settings.

Those claims require corresponding technical evidence.

10. Project Status

Documentation status: current as of 2026-12-31.

Implementation status: verified locally against commit `47892fd` (merge of PR #16).

Verification evidence (Git Bash, Windows, Node 22, 2026-12-31):

Check| Command| Result
Install| `npm ci`| 93 packages, 0 vulnerabilities
Tests| `npm test`| 112 passed / 112 (4 files)
Build| `npm run build`| 32 modules transformed, 4 precached URLs
Audit| `npm audit`| 0 vulnerabilities

Scope note: this evidence covers the data layer, the persistence layer, the import
handler and the production build. It does **not** cover a browser-driven end-to-end
run, and the Service Worker (`public/sw.js`) has no automated test.

Release status: Not established by this document. No production deployment or
publishing is authorized by this record; see section 8.

---

Dashboard-GS — DIMA AI & Project Intelligence
