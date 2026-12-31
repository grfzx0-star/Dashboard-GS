# Changelog

Chronological record of Dashboard-GS changes, derived from the **merged** pull
requests on `main`, verified against the GitHub API (47 merged pull requests:
#1 … #48 without #25, which was closed without merge).

## How to read this file

- **Verified facts** — every entry was read from the GitHub API: pull request
  number, merge commit SHA, merged state. Nothing here is inferred.
- **Ordering** — by pull request number, descending (not merge order: #28
  merged before #27). 46 of the 47 merged pull requests landed on 2026-12-31;
  only #1 is from 2026-12-18, so a date sort would not describe the order the
  work arrived in.
- **Original baseline** — `c253ad1` (merge of #26), when this changelog
  was initially prepared.
- **Current baseline** — `1682301` (merge of #48).
- **Status** — merged into `main` through PR #28.
- **GitHub Releases** (`v1.0-rc` at `0e58a68`) are point-in-time snapshots,
  referenced here, not a substitute for history.
- Work that is not merged is not listed. It is added only after its number,
  state and merge commit have been verified.
- Full 40-character merge SHAs and merge timestamps are listed in
  `docs/EVIDENCE.md` §8.

## v1.0-rc — 2026-12-31 — 0e58a68

Tag `v1.0-rc` (prerelease) points at the merge commit of #23.

### Documentation and audit closure

- #23 `0e58a68` docs: close G-5 in the audit register
- #21 `e353b7f` docs: close F-ARCH-1 in the audit register
- #18 `40a700c` docs: engineering benchmark of reference dashboard projects
- #17 `d276795` docs: fix PROJECT_OVERVIEW drift (D-1..D-3) and add AUDIT_REGISTER

### Refactoring

- #20 `45e788a` refactor(F-ARCH-1): extract the seven tabs — App.jsx becomes a shell (stage 2)
- #19 `b90c73e` refactor(F-ARCH-1): extract useWorkspace hook and shared UI pieces (stage 1)

### Tests

- #22 `13b8174` test(sw): cover public/sw.js paths and close the C-3 gap

### Security and dependencies

- #16 `47892fd` chore(deps): vite 6.4.6, vitest 4.1.12, plugin-react 5.2.0 — clears all 6 advisories (F-SEC-2)

### Bug fixes

- #15 `ed5047b` test(import): exercise the real reader.onerror through bindFileReader (I5 gap)
- #14 `26f722c` fix: persist-before-state (C-2), waitUntil cache writes (C-3), FileReader.onerror (C-4)
- #13 `1a95f27` fix(db): guard validateSnapshot against null/primitive entries (C-1)
- #11 `25b6ca8` fix(ui): filter every list by the active project (F-UI-1)
- #7 `1201547` fix(db): refuse to reset when the state cannot be read (F-DATA-1b)
- #6 `653ffb2` fix: single-source transitions, explain rejections, CSP (D-01, D-02, F-SEC-1, F-CLI-1)
- #5 `a8064ee` fix(db): back up an invalid snapshot before resetting it (F-DATA-1)

### Features

- #12 `63e034f` feat(news): migrate legacy research news into newsItems (idempotent, research kept)
- #10 `2e36125` feat(pwa): Service Worker precache + versioned cache + update prompt; actor in verification log
- #9 `62d4a0b` feat(news): schema v3 — newsItems, v2→v3 migration, AI News tab (F-DATA-2)
- #8 `4b64cbe` feat(research): structured research records (headline, date, source, url)
- #3 `8e18e6c` feat(pwa): Dashboard-GS PWA v0.1 — MVP source

### Build and documentation

- #4 `fa0194e` ci: add GitHub Actions workflow
- #2 `9f79cdd` docs: normalize repository badge
- #1 `b8e4308` Add project overview documentation for Dashboard-GS (2026-12-18)

## After v1.0-rc

- #48 `1682301` fix(import): normalise a missing revision at staging — legacy workspace case
- #47 `470b225` fix(r03): pin the revision at import preview; validate the migration re-read
- #46 `e5bc82c` fix(import): unique id per import_reset entry
- #45 `867888d` fix(import): narrow the import_reset exemption to VERIFIED -> PENDING_VERIFICATION
- #44 `4c7a500` fix(import): D10 — nothing arrives as VERIFIED (R-03 CAS on commit and migration)
- #43 `d9177b6` chore: rename the legacy helper, refresh the changelog (#36-#42)
- #42 `dd3b15e` fix(d8a): upgrade safety — a stored legacy log never resets the workspace
- #41 `eb817f5` fix(d8a+r03): trusted legacy exemption + atomic compare-and-set writes
- #40 `53b2556` fix(d8a): DEMO_DATA is a terminal state, with a compatibility path for old logs
- #39 `85cb337` test(phase3): Playwright E2E and the cross-tab lost-update fix (R-03)
- #38 `b5eb589` feat(phase2): research input validation in the UI
- #37 `92b1eee` feat(phase2): evidence lifecycle — edit, update reference, fail-closed delete
- #36 `d7d9459` fix(phase1): close R-01/R-02 validation gaps and reject undefined activeProjectId
- #35 `3424848` docs: ADR-001 — multi-agent framework selection deferred
- #34 `7a2beeb` feat(phase2): task lifecycle — toggle, rename and delete
- #33 `c1b623e` fix(import): refuse a file whose size cannot be read (fail closed)
- #32 `2ff6c5f` feat(phase1): schema invariants — unique ids, project references, log shape
- #31 `fe5c60d` fix(import): clear a stale preview and translate the replace warning
- #30 `55de3b3` feat(phase0): import size guard and staged import with confirmation
- #29 `3db2e21` fix(phase0): explicit error status, IndexedDB integration tests, docs sync
- #28 `771adab` docs: reconcile the local archive and record the verified PR history
- #27 `90fd333` fix(phase0): hydration lock and serialised mutations
- #26 `c253ad1` feat(pwa): add manifest and icons so the app is installable
- #24 `232f2d3` feat(reports): per-project report module with CSV/JSON export

### Closed without merge

- #25 feat(pwa): add installability manifest and app icon — superseded by #26
