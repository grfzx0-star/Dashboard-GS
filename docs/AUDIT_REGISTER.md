# Dashboard-GS — Audit Register

Register of audit findings raised against the Dashboard-GS PWA, their fix
commits and the evidence that closes them.

- Repository: `grfzx0-star/Dashboard-GS`
- Branch / commit of record: `main` @ `47892fd` (merge of PR #16) — the baseline this
  register describes. Work merged afterwards is recorded in `docs/CHANGELOG.md`;
  open findings that post-date the cycle are listed in
  `docs/ADR-001-MULTI-AGENT-READINESS.md` §4 (R-01…R-03).
- Register date: 2026-12-31
- Verification host: Windows, Git Bash, Node 22

Status vocabulary:

| Status | Meaning |
| --- | --- |
| `closed` | Fix is merged and covered by an automated test or a verifiable command. |
| `partial` | Fix is merged, but a stated sub-part has no automated coverage. |
| `open` | No fix merged yet. |
| `undocumented` | The finding ID exists in review notes but its definition is not recorded in this repository. |

---

## 1. Review Matrix v1.1 — AUD-12-01 … AUD-12-05

| ID | Finding | Severity | Status | Commit | Evidence |
| --- | --- | --- | --- | --- | --- |
| AUD-12-01 | Date validation | P2 | closed | `083fe12` | `isValidPublishedAt()` — month 01–12, day checked against month length including leap years; used by `validateSnapshot` and `migrateLegacyNews`; 6 tests (`2026-99`, `2026-02-31`, `2026-13-40` rejected) |
| AUD-12-02 | Dedupe by ID only | P2 | closed | `7da3170` | `newsIdentity(projectId, url, headline)` + `knownContent` set; test *deduplicates by content when the ids differ* |
| AUD-12-03 | djb2 collision | P2 | closed | `7da3170` | `stableNewsId()` = djb2 + FNV-1a → `news-auto-<djb2>-<fnv1a>` (~64 bit); test asserts the id shape |
| AUD-12-04 | Integration tests | P2 | closed | `e54931b` | Pipeline extracted as `prepareImport()` and used by `importJson()`; 4 tests cover malformed JSON, invalid snapshot, v2-with-legacy-news, v3 passthrough. The IndexedDB integration test runs through `loadOrMigrate()`. No browser-level end-to-end test exists. |
| AUD-12-05 | ID type inconsistency | P2 | closed | `7da3170` | `known` compares `String(n.id)`; test *treats a numeric id and its string form as the same record* |

Scope note: the pipeline called by the React handler is fully unit-tested
(`prepareImport`, `loadOrMigrate`). The handler itself (`FileReader.onload` /
`setError` / `commit`) is exercised through `bindFileReader()` since `dbc0155` (PR #15).

---

## 2. Phase 4 — C-1 … C-4

| ID | Finding | Severity | Status | Commit | Evidence |
| --- | --- | --- | --- | --- | --- |
| C-1 | `validateSnapshot()` threw a `TypeError` on `null` entries instead of returning `{ ok: false, reason }` | P2 | closed | `be4aaad` (PR #13) | Null/primitive entries guarded; assertions in `src/db.test.js` |
| C-2 | `commit()` set UI state before persistence completed | P2 | closed | `c4eeb13` (PR #14), superseded by CAS path in PR #44 | `useWorkspace.commit()` awaits `saveStateIfRevision()` before `setSnapshot()`; `src/atomicWrite.test.js` covers successful revision writes and stale-revision rejection. The obsolete `src/persistence.test.js` helper and test were removed in PR #50. |
| C-3 | `cache.put()` not inside `event.waitUntil()` in `public/sw.js` | P2 | closed | `7c3068f` (PR #14) | Cache writes now inside `event.waitUntil()`. Covered by `src/sw.test.js` (10 tests): install precache without `skipWaiting`, activate cache cleanup, `SKIP_WAITING` message, non-GET and cross-origin passthrough, navigation cached via `event.waitUntil`, offline fallback to `/index.html`, cache-miss fetch-and-store, cache hit without network, non-ok response not cached. |
| C-4 | `FileReader` had no `onerror` | P2 | closed | `7c3068f` (PR #14) | `handleImportResult` + `bindFileReader()`; read-error constant and defensive null result asserted in `src/importHandler.test.js` |
| I5 | The reader error path was never executed by a test | P3 | closed | `dbc0155` (PR #15) | `bindFileReader()` makes `reader.onerror` reachable from a test; the real error handler is exercised, not just the result mapping |

---

## 3. Security findings

| ID | Finding | Status | Commit | Evidence |
| --- | --- | --- | --- | --- |
| F-SEC-2 | Vulnerable dev dependencies (6 advisories: 3 moderate, 3 critical) | closed | `279b193` (PR #16, path A) | `vite@6.4.6`, `vitest@4.1.12`, `@vitejs/plugin-react@5.2.0`; `npm audit` → 0 vulnerabilities, `npm audit --omit=dev` → 0 vulnerabilities |

---

## 4. Documentation findings — D-1 … D-3

Documentation drift between `docs/PROJECT_OVERVIEW.md` and the code. Fixed in
the documentation patch that accompanies this register.

| ID | Drift | Status | Resolution |
| --- | --- | --- | --- |
| D-1 | Database / schema versions: the overview carried the obsolete `Schema version = 2` | closed | Section 4 now documents `DB_VERSION = 2` and `SCHEMA_VERSION = 3` (schema v3 since PR #9, legacy news migration since PR #12) together with the `migrateSnapshot()` / `migrateLegacyNews()` pipeline |
| D-2 | Module status: the overview presented nine modules as if all existed | closed | Section 3 now separates the implemented tabs (`overview, projects, evidence, tasks, research, aiNews, settings` — the `TABS` array in `src/App.jsx`) from the planned-only entries (`Favorites`, `Reports`, `Governance`, which resolve to the "coming soon" state) |
| D-3 | Technology dependencies: the overview listed `lucide-react` and `Recharts`, neither of which is installed | closed | Section 4 now lists the real production dependencies (`react` ^18.3.1, `react-dom` ^18.3.1) and dev dependencies (`vite` ^6.4.6, `vitest` ^4.1.12, `@vitejs/plugin-react` ^5.2.0, `fake-indexeddb` ^6.0.0), and marks the two libraries as *not installed* |

---

## 5. G-1 … G-6

Governance / repository items. G-5 and G-6 are closed. G-1 … G-4 are
**not findings against the Dashboard-GS code** — they are external multi-harness
research items tracked outside this repository and are recorded here only so the
register is complete.

| ID | Definition | Status | Evidence |
| --- | --- | --- | --- |
| G-1 | External multi-harness research — outside Dashboard-GS code scope | UNDEFINED IN REPO | No in-repo definition; no closure criteria supplied |
| G-2 | External multi-harness research — outside Dashboard-GS code scope | UNDEFINED IN REPO | No in-repo definition; no closure criteria supplied |
| G-3 | External multi-harness research — outside Dashboard-GS code scope | UNDEFINED IN REPO | No in-repo definition; no closure criteria supplied |
| G-4 | External multi-harness research — outside Dashboard-GS code scope | UNDEFINED IN REPO | No in-repo definition; no closure criteria supplied |
| G-5 | Repository badge documentation state | closed | PR #2 was rebased onto `main` (`a9b7aa1`) and merged in `9f79cdd`. The `README.md` conflict with `c9bc470` was resolved by keeping both badges: the shields.io repository badge and `assets/repository-identity.svg`. |
| G-6 | CI / branch protection | closed | GitHub Actions workflow `.github/workflows/ci.yml` is active and branch protection has been in place since PR #4 |

G-1 … G-4 stay `UNDEFINED IN REPO` until closure criteria are supplied from outside
this repository; they do not block the Dashboard-GS audit cycle.

---

## 6. Verification evidence for `47892fd`

All commands were run from the repository root (`package.json` lives there)
on 2026-12-31.

| Check | Command | Result |
| --- | --- | --- |
| Install | `npm ci` | 93 packages added, 0 vulnerabilities |
| Dependencies | `npm ls vite vitest @vitejs/plugin-react` | `vite@6.4.6`, `vitest@4.1.12`, `@vitejs/plugin-react@5.2.0` |
| Tests | `npm test` | **112 passed / 112** (4 files: `db.test.js`, `csv.test.js`, `persistence.test.js`, `importHandler.test.js`) |
| Build | `npm run build` | 32 modules transformed, `[sw-manifest] cache … 4 precached URLs` |
| Audit | `npm audit` | 0 vulnerabilities |
| Audit (prod) | `npm audit --omit=dev` | 0 vulnerabilities |
| Working tree | `git status --short --branch` | clean, `master...origin/main` |

The same three steps (`npm ci`, `npm test`, `npm run build`) run in CI via
`.github/workflows/ci.yml`; the check on the pull request for this documentation
branch is green.

Not covered by this evidence:

- Browser-driven end-to-end run (no Playwright/CDP harness executed in this pass).
- Service Worker behaviour in a real browser — `src/sw.test.js` runs the worker against a mocked scope, not in a browser.
- Production deployment, publishing or release — see section 8 of `PROJECT_OVERVIEW.md`.

---

## 7. Architecture findings

| ID | Finding | Severity | Status | Commits | Evidence |
| --- | --- | --- | --- | --- | --- |
| F-ARCH-1 | `src/App.jsx` was a single 548-line component | P3 | closed | `b57cf97` (PR #19), `03d532b` (PR #20) | Stage 1 extracted `src/hooks/useWorkspace.js`, `src/ui/badges.jsx` and `src/utils.js`; stage 2 moved the seven tabs into `src/tabs/*Tab.jsx`. `App.jsx` is now a 135-line shell (tab map, header, nav, update notice, export/import). `npm test` 112/112, `npm run build` 42 modules. |

## 8. Remaining work

1. **G-1 … G-4** — external multi-harness research, tracked outside this repository.

No open finding remains inside this repository.

---

Dashboard-GS — DIMA AI & Project Intelligence

## 9. Evidence limits at cycle close (2026-12-31)

| Statement | Status |
| --- | --- |
| Consistency review of D8a / D10 / R-03 | PARTIAL — spot check of the write paths, not every rule × path |
| Reviewer independence | reviews by an external assistant + gh; not an independent human auditor |
| `newsItems[].demotedFrom` / `demotedAt` | descriptive note, not a tamper-proof audit trail — a forged value in an imported file is kept, and a later demotion overwrites the date |
| R-03 closure | two Playwright e2e tests cover **sequential** writes from two tabs, not simultaneous ones; run locally and green in CI |
| Agent output -> Dashboard-GS | not permitted by policy while the Proposal Path is unimplemented; this is a documented rule, not a check the code enforces |
| `updateEvidence` and a VERIFIED record | `updateEvidence()` keeps a `VERIFIED` record `VERIFIED` after its `title` or `evidenceRef` is changed — the UI-level guard has not been audited. **Open item, no code change made.** |
