# Dashboard-GS — Engineering Benchmark (Reference Projects)

Read-only study of open-source dashboard projects, done to inform the next
Dashboard-GS work (F-ARCH-1 — splitting `src/App.jsx`).

- Date: 2026-12-31
- Method: GitHub API reads of repository metadata, source files and docs
- Constraint: Dashboard-GS keeps React + Vite + IndexedDB + local-first, with no
  new runtime dependency. Nothing from these projects is vendored or installed.

## 0. Licence position

| Project | Licence | What that allows here |
| --- | --- | --- |
| `tabler/tabler` | MIT | Code reuse is permitted with attribution. Not installed: its JS/CSS would add a Bootstrap stack to a package that deliberately has none. |
| `koala73/worldmonitor` | AGPL-3.0 | **Patterns only.** No code may be copied into this repository. |
| `grafana/grafana` | AGPL-3.0 | **Patterns only.** |
| `metabase/metabase` | NOASSERTION (Clojure) | **Patterns only.** |

Consequence: everything below is a design idea re-expressed for this codebase,
not transplanted source.

## 1. News and source provenance (from World Monitor)

World Monitor attaches provenance to every headline. Three ideas are worth
re-expressing in Dashboard-GS's `newsItems`:

1. **Source tier** — wire/government > major outlet > specialty > aggregator,
   scored 1..4. Used for display and for scoring.
2. **Provenance state is explicit, not implied** — a source is either `reviewed`
   (present in the registry) or `unknown`, and `unknown` is treated as
   *riskier than low*. Unknown must fail closed, never default to trusted.
3. **Credibility is a separate score from importance.** Their weights:

   ```
   credibility = 0.30 * tierScore + 0.50 * propagandaRiskScore + 0.20 * corroboration
   corroboration capped at 5 independent sources
   high-risk sources are capped at 40 regardless of the rest
   ```

   The separation matters: "is this newsworthy" and "how much should I trust
   this source" are different questions and must not share one field.

### Mapping to Dashboard-GS

Dashboard-GS already has a verification vocabulary (`VERIFIED`,
`PENDING_VERIFICATION`, `ASSUMPTION`, `DEMO_DATA`) that World Monitor does not.
The two must not be merged:

| Dashboard-GS state | Meaning | Relation to source provenance |
| --- | --- | --- |
| `VERIFIED` | The record has been checked by the user | Requires a *reviewed* source; an `unknown` source can never be `VERIFIED` |
| `PENDING_VERIFICATION` | Recorded, not yet checked | Default for an imported headline |
| `ASSUMPTION` | Inferred, not evidenced | Correct state for a source with no registry entry |
| `DEMO_DATA` | Demonstration only | Never promoted, per section 7 of the overview |

Proposed additive fields for a `newsItems` record (no migration needed while
absent — treat missing as `unknown`):

```
sourceTier: 1..4 | undefined        // undefined => treat as 4
sourceReview: 'reviewed' | 'unknown'
credibility: number | undefined     // derived, never stored as the only truth
```

## 2. Overview cards and reports (from Grafana / Metabase)

Both separate the query from the presentation, and both label a metric with its
status colour rather than its value alone. Applied here:

- Overview cards count records **per verification state**, so the number that
  matters (`VERIFIED`) is never mixed with `DEMO_DATA`. Dashboard-GS already has
  the states; the card is the place they must be visible.
- Reports reuse the same filtered set as the project lists
  (`filterByProject`) so a report can never show another project's rows. This is
  the F-UI-1 rule extended to exports.
- CSV export keeps the formula-injection guard that already exists in `csv.js`;
  a JSON export is the machine-readable counterpart for local agents.
- Nothing from their query engines is relevant: there is no server here.

## 3. RTL and lightweight CSS (from Tabler)

Tabler ships an RTL stylesheet variant because Bootstrap uses physical
properties. Dashboard-GS does not need that: it already sets
`dir={lang === 'ar' ? 'rtl' : 'ltr'}` on `.app-shell` and `src/styles.css`
contains **no** `text-align`, `left:`, `right:`, `border-left` or `border-right`.

Verified on this commit: the stylesheet is flex-based with logical spacing, so
the RTL layout inherits correctly from the single `dir` attribute. The only rule
to record for future components: **use logical properties**
(`margin-inline-start`, `padding-inline-end`, `inset-inline`), never physical
ones — the same rule Bootstrap needs a second stylesheet to work around.

## 4. What F-ARCH-1 should look like

`src/App.jsx` is 548 lines with a single component. The split suggested by this
benchmark:

| Module | Content | Source pattern |
| --- | --- | --- |
| `src/ui/badges.jsx` | Verification-state badge, source-tier badge | §1 |
| `src/ui/StatCard.jsx` | One metric + status colour | §2 |
| `src/tabs/OverviewTab.jsx` | Counts per verification state | §2 |
| `src/tabs/AiNewsTab.jsx` | Headline list with provenance | §1 |
| `src/tabs/EvidenceTab.jsx`, `ProjectsTab.jsx`, `TasksTab.jsx`, `ResearchTab.jsx`, `SettingsTab.jsx` | The remaining tabs | — |
| `src/hooks/useWorkspace.js` | IndexedDB load/migrate/commit | — |

Rules while splitting: no new dependency; keep `filterByProject` on every list;
keep the tests at 112/112 or raise the count.

## 5. Not adopted

| Idea | Why not |
| --- | --- |
| Bootstrap 5 / `@tabler/core` | Adds a CSS+JS framework to a two-dependency package and to the Service Worker precache. |
| Playwright CDP harness | Useful later for the C-3 Service Worker test gap, not for F-ARCH-1. |
| Map / 3D / live-video layers | Outside the project scope defined in section 1 of the overview. |
| Server-side query engines | There is no server; local-first is a design rule, not a phase. |

---

Dashboard-GS — DIMA AI & Project Intelligence
