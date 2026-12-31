# Agent Platform Evaluation — free / local-first alternatives

Research note for Phase 4. Read-only study; the decision itself lives in
`docs/ADR-001-MULTI-AGENT-READINESS.md` (framework selection deferred).

## Evidence status

**Verified (GitHub API, 2026-12-31):** licence and last-push date of
`pydantic/pydantic-ai`, `langchain-ai/langgraph`, `crewAIInc/crewAI`,
`microsoft/autogen`, `OpenHands/OpenHands`, `n8n-io/n8n`, `ollama/ollama`.

**Not verified in this note:** version tags, star counts, hardware figures,
electricity prices, hosted free-tier limits. No benchmark was run.

## Licence summary (verified)

| Project | Licence |
| --- | --- |
| Pydantic AI | MIT |
| LangGraph | MIT |
| CrewAI | MIT |
| OpenHands | MIT |
| Ollama | MIT |
| microsoft/autogen | CC-BY-4.0 per repository metadata |
| n8n | NOASSERTION — fair-code (Sustainable Use Licence), **not an OSI licence** |

`microsoft/autogen` and `ag2ai/ag2` are **different projects**: the first is the
original repository, the second an independent active fork (Apache-2.0). Do not
treat them as one.

## Cost note

Software cost is 0 €. Any electricity figure quoted in discussion — 0.362 €/kWh —
is an **assumed comparison value**, not a statistical claim and not a Eurostat
figure. Hardware draw figures are assumptions too.

## Integration rule (this is the important part)

An agent must never write to IndexedDB directly. Its output is a structured
proposal that enters Dashboard-GS through the existing gates:

```
prepareImport()  →  validateSnapshot()  →  commit(state, { expectedRevision })
```

That preserves D10 (nothing arrives as `VERIFIED`), R-03 (the preview pins its
revision) and the D8a history rules. A separate agent runtime, if it ever
exists, is a separate repository and a separate process.

## Governance primitives an agent layer would need first

1. Durable approval record with `argumentsHash`, `actor`, `expiresAt`,
   `consumedAt` — consumed atomically with the effect.
2. Execution journal kept **separate** from the approval state: `claimed →
   running → succeeded | failed | unknown`. `succeeded` means the tool returned;
   only an independent check sets `verified`.
3. Idempotency key checked before any side effect.
4. Tool gateway with an allowlist and a `projectId` scope the model cannot set.

No framework supplies these; they are application code in every case.

## Open limits

- Approval ≠ success, and after a crash the action may be `unknown` — resuming
  requires a human decision, not an automatic retry.
- External services without idempotency support cannot be made exactly-once.
- Local model quality on multi-file work is the practical ceiling, not the
  framework.

## Corrections carried over from the review round

- **Muse Glimmer 30B (Apache-2.0)** — reported by an external review as an
  open-weight model tuned for local tool-calling loops. **Not verified here**:
  its tool-calling reliability in a Dashboard-GS scenario has never been
  measured. Treat the claim as a lead, not as evidence.
- **Star counts drift** — the first draft quoted 127k for LangGraph; the GitHub
  API today returns ~47k. Star numbers are not an argument in this decision.
- **AutoGen licensing is inconsistent** — the original repository reports
  CC-BY-4.0 while forks and the PyPI package describe MIT/Apache-2.0. That
  inconsistency is itself a reason not to depend on it for governance.
- **Checkpointing is not exactly-once.** LangGraph's own documentation states
  that a resumed run re-executes the interrupted node, side effects included.
  Only an idempotency key checked before the effect protects against a repeat —
  the same lesson R-03 taught `mutate()`.

## Where execution must live

An agent may **propose**; only the PWA may **write**, and only through

`safeStateIfRevision` / `validateSnapshot` (i.e. `commit(state, { expectedRevision })`).

A tool layer that writes state directly would bypass the CAS and reopen R-03.
