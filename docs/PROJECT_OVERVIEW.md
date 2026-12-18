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

The planned application structure includes:

1. Overview
2. AI News
3. Projects
4. Technical Research
5. Evidence & Verification
6. Tasks & Activity
7. Favorites
8. Reports
9. Governance

4. Technology and Data Architecture

Frontend

- React
- JavaScript / JSX
- lucide-react
- Recharts

Local persistence

The application uses IndexedDB.

Parameter| Value
Database| "DashboardGS_DIMA_DB"
Database version| "2"
Object store| "workspace_state"
State key| "primary_snapshot"
Schema version| "2"

A migration pipeline is included in the application design.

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

Documentation status: DRAFT

Implementation status: Requires repository-level verification.

Release status: Not established by this document.

---

Dashboard-GS — DIMA AI & Project Intelligence
