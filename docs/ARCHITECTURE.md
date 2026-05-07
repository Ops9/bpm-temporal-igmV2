# Architecture

## Goal

A deterministic BPM control plane that supports (a) durable execution, (b) browser-based human review, (c) operator monitoring — with audit/replay semantics fit for IGM's regulated environment.

## Diagram

```
                ┌──────────────────────────────────────────────────┐
                │ Git (PR-reviewed) Workflow Definitions            │
                │ packages/worker/src/workflows/kycRefresh.ts       │
                └───────────────┬──────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Temporal Service (`temporal server start-dev`, in-memory)                │
│ - persists event history + run state                                    │
│ - drives retries / timeouts via activity options                        │
│ - exposes Web UI :8233                                                  │
└────┬────────────────────────────────────────┬───────────────────────────┘
     │ gRPC :7233                             │
     │                                        │
     ▼                                        ▼
┌─────────────────────────┐        ┌──────────────────────────────────┐
│ Worker (Node 20)         │        │ Inbox (Next.js 14)                │
│ packages/worker          │        │ packages/inbox                    │
│ - workflow isolate       │        │ - lists pendingHumanTask=true     │
│ - activity worker        │        │ - submits Update → workflow       │
│ - sinks → audit JSONL    │        │ - tails audit log                 │
└──────────┬──────────────┘        └──────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────┐
│ feedback/ledger.jsonl            │
│ immutable event stream           │
│ (mirrors ADR-0004 audit pattern) │
└─────────────────────────────────┘
```

## Determinism contract

Workflow code lives in `packages/worker/src/workflows/`. It must NOT call:

- `Date.now`, `new Date()` (use `Temporal.now` workflow APIs)
- `Math.random`
- `setTimeout` (use `wf.sleep`)
- `fetch` / file I/O (push into activities)
- mutable module state

All side effects flow through **activities** (in `src/activities/`). The worker registers activities by name; the workflow calls them via `proxyActivities`.

A regression test (`packages/worker/test/kycRefresh.replay.test.ts`) executes the workflow against a saved history via `@temporalio/testing`. Any non-determinism introduced into workflow code makes this test fail.

The CLI `pnpm replay <workflowId>` does the same against a live Temporal server — copy a `RunID` from the Web UI, run replay, catch drift.

## Step semantics — platform contract

Each activity defines:

- `startToCloseTimeout` (default 2 min)
- `retry.maximumAttempts` (default 5)
- `retry.nonRetryableErrorTypes: ['ValidationError']` — typed validation errors short-circuit retries
- idempotency by case-derived key (see `applyRemediation`, `lockProfile`, `notifyAdvisor`)
- compensation hook (saga: `compensateLock` for `lockProfile` failures or human REJECT)

This materialises the "platform contract" called for in DeterministicEngineV1 §2.6.

## HITL pattern

A **Temporal Update** (`submitHumanDecision`) — not a Signal — drives the resume:

- synchronous from the caller's perspective (returns a result)
- has a validator that runs before any state mutates (rejects malformed decisions cleanly back to the inbox)
- replays cleanly because the workflow stores only the decision payload, not wall-clock time

The inbox finds pending tasks via the Temporal Visibility API, filtered by the `pendingHumanTask` Boolean search attribute. For each, it issues the workflow `pendingHumanTask` Query to fetch the form schema + payload.

## Audit / event history

Two write paths:

1. **Activity-side** — each activity calls `appendAudit(...)` directly on success/failure. Captures `STEP_*`, `AGENT_*`, `COMPENSATION_RUN`.
2. **Workflow-side** — `proxySinks()` exposes `audit.log(...)` from inside the workflow. The sink fn runs in worker context (not the workflow isolate) and is suppressed during replay. Captures `WORKFLOW_STARTED`, `WORKFLOW_COMPLETED`, `HUMAN_TASK_CREATED`, `HUMAN_DECISION`.

Both paths append to `feedback/ledger.jsonl` (mirrors ADR-0004 pattern). The inbox's `/api/audit` endpoint tails it for an "Activity" sidebar.

## Search attributes (custom)

| Name | Type | Purpose |
|---|---|---|
| `caseId` | Keyword | Find every workflow for a case |
| `pendingHumanTask` | Bool | Drives the inbox listing query |
| `kycStage` | Keyword | Filterable view per stage |

Registered at `temporal server start-dev` boot via `--search-attribute` flags (see root `package.json` `temporal` script).

## What lives where

| Path | Responsibility |
|---|---|
| `packages/shared` | Types, zod schemas, audit helper. No Temporal imports. |
| `packages/worker/src/workflows` | Deterministic orchestration code only. |
| `packages/worker/src/activities` | Side-effecting code. May import Node APIs, Anthropic SDK (Phase 2), DB drivers. |
| `packages/worker/src/interceptors` | Sink definitions; bridge from workflow isolate to worker process. |
| `packages/worker/src/seed.ts` | One-shot CLI to start 4 example workflows. |
| `packages/worker/src/replay.ts` | One-shot CLI to replay a live workflow's history against current code. |
| `packages/inbox` | Next.js 14 app. Server components query Temporal; client components submit Updates. |
