# ADR-001 — Multi-Agent Architecture Readiness

- **Status:** Proposed — **Deferred**
- **Date:** 2026-12-31
- **Baseline:** `main` after PR #34 (`7a2beeb`)
- **Scope:** future agent runtime and orchestration only

## 1. Decision

**Defer framework selection.** No agent framework (Pydantic AI, LangGraph,
Microsoft Agent Framework, Mastra, CrewAI) and no MCP client is added to this
repository while Phase 2 and Phase 3 are open.

When an agent use case exists, the **first candidate to evaluate** is
**Pydantic AI alone** with application-level sequential orchestration. LangGraph
is re-evaluated only if a measured workflow needs branching, loops, parallel
branches or time-travel.

## 2. Context — verified facts

| Fact | Evidence |
| --- | --- |
| The repository contains **no LLM, no agent runtime, no HTTP client** | `grep -rniE "openai\|anthropic\|ollama\|langchain\|pydantic\|fetch\(\|axios" src/` → 0 matches |
| Production dependencies are `react` and `react-dom` only | `package.json` |
| Persistence is one IndexedDB record | `src/db.js`: `DB_VERSION = 2`, `SCHEMA_VERSION = 3`, store `workspace_state`, key `primary_snapshot` |
| Writes are serialised and validated | `src/mutationQueue.js`, `src/hooks/useWorkspace.js` → `mutate()`, `src/workspaceGuards.js` |
| Import is already gated by a human confirmation | `src/importHandler.js` → `bindStagingFileReader()`, `applyStagedImport()` |
| Phase 0 and Phase 1 are closed | `docs/CHANGELOG.md` — PR #27, #29, #30, #31, #32, #33 |

No feature in the current application requires an agent runtime.

## 3. Why defer

1. There is no orchestration to orchestrate: no task queue, no tool surface, no
   approval record, no audit ledger of actions.
2. Governance requirements (approval, isolation, least privilege, audit) are
   **framework-independent**; choosing a framework does not satisfy any of them.
3. `verificationLogs` is a plain array: a prerequisite for provable agent action
   is a tamper-evident log, not a runtime library.
4. Four of the five candidates would introduce a second runtime and a second
   state store next to IndexedDB.
5. Combining Pydantic AI with LangGraph would create two overlapping state
   models — the class of defect Phase 0 removed.

## 4. Open findings that block agent work

| ID | Finding | Status |
| --- | --- | --- |
| R-01 | `verificationLogs[].evidenceId` is not checked against the `evidence` collection | **closed** (PR #36) |
| R-02 | `from → to` on a log entry is not checked with `canTransition()` | **closed** (PR #36) |
| R-03 | The mutation queue is in-process: it does not cover two browser contexts | open (Phase 3) |
| — | `activeProjectId: undefined` was accepted | **closed** (PR #36) — `prepareImport` normalises a missing value to `null` |

## 5. Prerequisites, in order

| Order | Deliverable | Why before any agent |
| --- | --- | --- |
| 1 | Phase 2 — task / evidence / research lifecycle | an agent cannot manage records that cannot be edited or deleted |
| 2 | Phase 3 — Playwright E2E (including two browser contexts) | proves the app in a real browser |
| 3 | **Audit hardening** — hash-chained, append-only log | an agent action must be provable |
| 4 | **Approval object** — durable, created before the effect | the human gate must outlive a restart |
| 5 | **Tool Gateway** (local, no LLM) — allowlist + policy + tests | governance is testable without a model |
| 6 | Benchmark (section 7) | produces the evidence this ADR lacks |
| 7 | Reopen this ADR with measured data | only then choose a framework |

## 6. Governance requirements (framework-independent)

Rules must be **code**, never prompt text.

| Requirement | Enforcement |
| --- | --- |
| Human approval | an approval record exists before any write; the write path refuses without it |
| Project isolation | every read goes through `filterByProject()` behind the gateway, not in a prompt |
| Least privilege | a per-agent tool allowlist; unknown tool → reject |
| Read-only default | write tools are absent unless explicitly granted |
| Idempotency | a key checked **in the same transaction** as the effect |
| Tamper-evident audit | hash-chained, appended before the effect |
| Independent verification | the producing agent is never the judge of its own result |
| Offline | local model and local tools; external calls refused when offline |

### Approval record (proposed, not implemented)

```json
{
  "approvalId": "approval-…",
  "taskId": "task-…",
  "projectId": "project-…",
  "toolName": "save_report",
  "argumentsHash": "sha256:…",
  "argumentsPreview": { "title": "…", "bytes": 4213 },
  "decision": "pending | approved | rejected | expired | consumed",
  "actor": "local-user",
  "requestedAt": 1700000000000,
  "decidedAt": 1700000001000,
  "expiresAt": 1700000061000,
  "singleUse": true,
  "consumedAt": null,
  "auditEntryId": "log-…"
}
```

A `singleUse` approval without `consumedAt` set atomically at execution time can
be replayed; `argumentsHash` must be computed over canonical JSON (sorted keys).

## 7. Benchmark design (proposed — not executed)

Configurations: **A** Pydantic AI alone · **B** LangGraph alone · **C** both ·
**D** minimal custom orchestrator.

Controlled variables: same local model and parameters, same fixture data, same
tool allowlist, same failure injection point, same schema and success criteria.

Scenario: research → independent verification → structured report → human
approval gate → simulated crash → restart.

Mandatory gates (security before performance):

- zero unauthorised executions
- zero project-isolation violations
- zero duplicate side effects after recovery
- 100% correct restoration of recorded approvals

Metrics: schema validity, completion rate, recovery correctness, duplicate side
effects, latency, tokens, peak memory, lines of glue code, test coverage.

## 8. Evidence status

**Verified** from the repository (section 2) and from primary documentation
fetched on 2026-12-31:

- Pydantic AI — durable execution overview, release v2.82.0 (2026-12-16)
- LangGraph — interrupts, checkpointers, persistence, `interrupt` reference
- Microsoft Agent Framework — overview (2026-10-28), workflow concepts (2026-10-28), Durable Task extension (2026-11-24)
- Mastra — get started, workflows, memory

**Not verified in this session:** CrewAI documentation, the MCP specification
page, any benchmark measurement, local-LLM latency, Windows runtime constraints.

## 9. Consequences

- No new dependency until Phase 2 and Phase 3 are closed.
- When added, the runtime is a separate local process; the PWA stays the control
  plane.
- Governance is implemented in the application, not delegated to a framework.

---

Dashboard-GS — DIMA AI & Project Intelligence
