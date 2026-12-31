# Agent Platform Evaluation — free / local-first alternatives

Research note for Phase 4. The decision itself lives in
`docs/ADR-001-MULTI-AGENT-READINESS.md` (framework selection deferred).

## Evidence status

**Verified** (GitHub API, 2026-12-31): licence and last-push date of
`pydantic/pydantic-ai`, `langchain-ai/langgraph`, `crewAIInc/crewAI`,
`microsoft/autogen`, `OpenHands/OpenHands`, `n8n-io/n8n`, `ollama/ollama`.

**Cited from external sources, not re-measured here:** the BDEW electricity
figure, the LangGraph interrupt behaviour, Muse Glimmer 1.5's release date and
licence.

**Not verified in this note:** framework version tags, hardware draw figures,
hosted free-tier limits. No benchmark was run. Muse Glimmer's reliability in a
Dashboard-GS scenario has never been measured.

## Licence summary (verified)

| Project | Licence |
| --- | --- |
| Pydantic AI | MIT |
| LangGraph | MIT |
| CrewAI | MIT |
| OpenHands | MIT |
| Ollama | MIT |
| microsoft/autogen | code is MIT (`LICENSE-CODE`), documentation `LICENSE` is CC-BY-4.0; the README states the project is **archived** |
| n8n | NOASSERTION — fair-code (Sustainable Use Licence), **not an OSI licence** |

`microsoft/autogen` and `ag2ai/ag2` are **different projects**: the first is the
archived original, the second an independent active fork.

## Cost note

Software cost is 0 €. The electricity comparison uses the **BDEW 2026 household
average of 0.370 €/kWh** — https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf .
Hardware power-draw figures are assumptions, not measurements.

## Integration rule — no agent output through the import path

The import path must **not** be used for agent output: `prepareImport()`
**replaces the whole workspace**, demotes every `VERIFIED` record (D10), and
takes `expectedRevision` from the moment the preview is opened. That is the
right behaviour for a user restoring a backup and the wrong behaviour for a
machine proposing a change.

**Required later — not implemented yet:** a separate *proposal* path that

1. applies only the listed changes (add/update/delete of specific records),
2. carries the base revision it was built on,
3. refuses the proposal if that revision is stale,
4. validates the resulting snapshot with `validateSnapshot()`,
5. writes through `saveStateIfRevision()`.

Until that path exists, no agent writes to Dashboard-GS at all.

## Governance primitives an agent layer would need first

1. Durable approval record with `argumentsHash`, `actor`, `expiresAt`,
   `consumedAt` — consumed atomically with the effect.
2. Execution journal kept **separate** from the approval state: `claimed →
   running → succeeded | failed | unknown`. `succeeded` means the tool returned;
   only an independent check sets `verified`.
3. Idempotency key checked before any side effect.
4. Tool gateway with an allowlist and a `projectId` scope the model cannot set.

No framework supplies these; they are application code in every case.

## Checkpointing is not exactly-once

LangGraph documents that a resumed run **re-executes the interrupted node from
its start**, side effects included —
https://docs.langchain.com/oss/python/langgraph/interrupts .
Checkpointing persists graph state, not the state of an external effect. Only
an idempotency key checked before the effect protects against a repeat — the
same lesson R-03 taught `mutate()`.

## Model note

**Muse Glimmer 1.5** (Meta) is Apache-2.0; Meta announced version 1.5 on
2026-12-18. The official Meta announcement and Hugging Face model card confirm
the release date and licence:
https://research.meta.ai/blog/muse-glimmer-1-5
https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B

Its reliability for Dashboard-GS tasks is **unmeasured**; treat it as a
benchmark candidate, not as evidence.

## Open limits

- Approval ≠ success, and after a crash the action may be `unknown` — resuming
  requires a human decision, not an automatic retry.
- External services without idempotency support cannot be made exactly-once.
- Local model quality on multi-file work is the practical ceiling, not the
  framework.
