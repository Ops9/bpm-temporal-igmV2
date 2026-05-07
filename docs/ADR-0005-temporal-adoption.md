# ADR-0005 — Adopt Temporal (TypeScript SDK) as the BPM durable execution backbone

| Status | Decided |
|---|---|
| Supersedes | ADR-0004 (BPM engine deferred) |
| Date | 2026-05-07 |
| Owner | IGM BPM platform team |

## Context

ADR-0004 deferred building an in-house BPM engine, preserving Git-versioned declarative routes + audit log but flagging missing durability, retries, and compensation. We now need a durable execution backbone that:

1. supports long-running, deterministic orchestration with replayable history
2. allows browser-based human review with a clean resume path
3. ships with first-class operator monitoring
4. fits IGM's regulated context (audit, replay, governance-as-code)
5. can be exercised end-to-end in a constrained environment with **no local install** (GitHub Codespaces only)

DeterministicEngineV1 evaluated Temporal, Conductor, Hatchet, DBOS, Inngest, n8n. The strongest fit on (1)–(4) is Temporal-class durable execution with a TS DSL.

## Decision

Adopt **Temporal + `@temporalio/sdk-typescript`** as the durable execution backbone.

- Workflows authored in TypeScript (deterministic), in `packages/worker/src/workflows/`.
- Activities (side effects, agent calls) in `packages/worker/src/activities/`.
- HITL gates implemented via Temporal **Update** (validated, synchronous resume) plus a **Query** (`pendingHumanTask`) that exposes the form schema + payload to the inbox.
- Monitoring: bundled **Temporal Web UI** (`temporal server start-dev` exposes :8233).
- Persistence (dev/test): in-memory dev server. Phase 2: Postgres (config flip).
- Deployment for example/test: GitHub Codespaces devcontainer.

## Alternatives considered

| Option | Why not (for this decision) |
|---|---|
| Conductor (Netflix) | JSON-native, bundled UI, supports compensation. But: at-least-once task delivery requires careful idempotency contracts; semantics differ from Temporal. Reconsider if JSON-as-primary becomes the governance preference. |
| Hatchet | Postgres-backed, integrated dashboard, lighter ops. But: workflow/task semantics vs full replay model needs validation per use case; smaller community. |
| DBOS Transact | Embedded library — minimal control plane. Attractive for single-service durability, but you still need a separate ops UI; less natural for HITL-heavy flows. |
| Inngest | Strong DX, observability built-in. Designed primarily as managed/SaaS; self-host story is improving but not the org's strongest suit. |
| n8n | Visual automation tool, not a durable execution platform. Use for prototyping integrations only. |
| Build in-house (continue ADR-0004) | Already deferred — does not solve durability/retries/compensation; rebuilds what Temporal provides. |

## Consequences

**Positive**
- Workflows are Git-versioned `.ts` files — peer-reviewed, type-checked, replay-tested.
- Operators get monitoring "for free" via Temporal Web UI.
- HITL via Temporal Update gives a validated, synchronous resume path with clean error reporting.
- The "platform contract" (idempotency, retry, timeout, compensation, audit) is encoded as typed activity options.

**Negative / accepted trade-offs**
- Engineers must follow deterministic coding constraints in workflow files (mitigated by `@temporalio/eslint-plugin`, replay tests, this ADR).
- Operating Temporal server in production requires either Temporal Cloud or self-hosted multi-service deployment (next ADR).
- `temporal server start-dev` resets state on container rebuild — fine for the demo, not for staging/prod.

## Migration path

| Phase | Scope |
|---|---|
| **Phase 1 (this repo)** | Codespaces dev server, in-memory persistence, mocked agent activity, Next.js inbox without auth, single workflow (`kycRefresh`). |
| **Phase 2** | Postgres persistence (Temporal + inbox task records). Real Anthropic API for `runRiskScreening` behind `USE_REAL_LLM` flag. Azure AD OIDC on inbox + Temporal UI. Teams Adaptive Card notifications. |
| **Phase 3** | Self-hosted Temporal cluster or Temporal Cloud namespace. Multiple workflows (account opening, transfers, etc.). Versioning policy enforced via worker build IDs. |
| **Phase 4** | Workflow definition compilation step (declarative source → typed workflow package) so business analysts can edit YAML/JSON while engineers retain typed compile-time guarantees. |

## Open questions

- Which Anthropic model to default to in Phase 2: Claude Haiku 4.5 (cost-optimal) vs Sonnet 4.6 (higher fidelity for risk screening)?
- Do we host Temporal ourselves or buy Temporal Cloud? (defer until Phase 3)
- How do we govern workflow versioning when business processes change mid-flight? (Temporal supports patching APIs; ADR-0006 should formalise the policy)

## References

- DeterministicEngineV1 brief — `_SF.Design/`
- Temporal TypeScript SDK quickstart — `_SF.Design/Source httpsdocs.temporal.iodevelop.txt`
- ADR-0004 — BPM engine deferred (superseded by this ADR)
