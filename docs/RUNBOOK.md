# Runbook — 3-capability demo (KYC/NIGO)

This is the click-by-click script for a live demo in GitHub Codespaces. Total time: ~5–10 min.

## 0. One-time setup

1. Push this repo to your **personal GitHub** account.
2. From the repo page → **Code → Codespaces → Create codespace on main**. Wait ~3 min for the devcontainer to boot.
3. The post-create script installs Temporal CLI, runs `pnpm install`, builds packages, and creates `feedback/ledger.jsonl`.
4. The `postAttachCommand: pnpm dev` starts three processes concurrently in a single terminal:
   - `temporal server start-dev` → :7233 (gRPC) and :8233 (Web UI)
   - the Worker (waits for :7233, then connects)
   - Next.js inbox (waits for :7233, then starts on :3000)
5. In the **Ports** panel, three forwarded ports appear. Open `Inbox` and `Temporal UI` in browser tabs.

## 1. Capability 1 — Orchestration (durable execution)

In the Codespaces terminal, open a new terminal tab and run:

```bash
pnpm seed
```

You should see:

```
[seed] starting 4 workflows on queue=kyc-bpm
  [seed] started kyc-KYC-001
  [seed] started kyc-KYC-002
  [seed] started kyc-KYC-003
  [seed] started kyc-KYC-004
[seed] done. Open the Temporal UI on :8233 and the Inbox on :3000.
```

**Open the Temporal UI tab.** You should see four workflows, statuses:

| Case | Status |
|---|---|
| `kyc-KYC-001` | Completed |
| `kyc-KYC-002` | Running (awaiting human) |
| `kyc-KYC-003` | Running (awaiting human) |
| `kyc-KYC-004` | Completed (after 2 retries) |

Click `kyc-KYC-001` → see the deterministic step history: `pullClientProfile` → `runRiskScreening` (mocked agent) → `lockProfile` → `notifyAdvisor`. Done.

Click `kyc-KYC-004` → in the **Pending Activities** / event history, observe two `ActivityTaskFailed` events for `lockProfile` followed by `ActivityTaskCompleted` on attempt 3. This is Temporal's built-in retry policy — no orchestration code wrote that.

### ✅ Demonstrates

- durable execution with persisted history
- deterministic step ordering
- typed activity options as the "platform contract" (idempotency, retry, timeout, compensation)
- audit trail in `feedback/ledger.jsonl`

## 2. Capability 2 — HITL UI / task inbox

**Open the Inbox tab** (port 3000). You see two pending tasks:

- **KYC-002 — Bohdan Lysenko** with `ADDRESS_MISMATCH`
- **KYC-003 — SANCTIONED Connor Mallory** with `SANCTIONS_HIT`

### 2a. Approve with edits

Click **KYC-002**. You see:

- Client profile (with `STALE 555 Old St`)
- Screening result + flag pills + collapsible model trace
- Decision form

Choose **Approve with edits**, type address `88 Bay St`, rationale `Phone-confirmed new address`, reviewer `you@igm.example`, **Submit**.

You're redirected to `/`. The inbox now shows only KYC-003.

Open the Temporal UI, refresh the workflow list. `kyc-KYC-002` is **Completed**. Click into it — observe the `WorkflowExecutionUpdate` event in the history, then `applyRemediation` → `lockProfile` → `notifyAdvisor`.

### 2b. Reject → saga compensation

Click **KYC-003** in the inbox. Choose **Reject**, rationale `Sanctions match confirmed via OFAC list`, reviewer `you@igm.example`, **Submit**.

Open the Temporal UI → `kyc-KYC-003` → it ran `compensateLock` → `notifyAdvisor` (with `outcome=CANCELLED`) → workflow ended **Completed** (with `outcome: CANCELLED` in the result; Temporal status is "Completed" because the workflow returned cleanly after compensation).

### ✅ Demonstrates

- HITL via Temporal **Update** (synchronous, validated)
- Server-side schema validation rejects malformed decisions before they touch state
- Saga compensation pattern wired to a human REJECT
- Inbox is independent of the engine; resumes via the engine's native primitive

## 3. Capability 3 — Monitoring / Ops UI

In the **Temporal UI** (:8233):

- Click **Workflows** → top filter bar.
- Type the search query: `pendingHumanTask = true AND ExecutionStatus = "Running"` → only outstanding HITL workflows.
- Type: `caseId = "KYC-004"` → see every run for KYC-004 (handy when a case has multiple retries or restarts).
- Click any run → **Stack Trace** tab → see exactly where the workflow is paused mid-execution.

### 3a. Replay regression net

Pick any completed workflow's `RunID` (copy from the UI). In a Codespaces terminal:

```bash
pnpm replay kyc-KYC-001 <runId>
```

Output: `[replay] OK — workflow replays deterministically against current code`.

Now break determinism on purpose: edit `packages/worker/src/workflows/kycRefresh.ts`, add `Math.random()` somewhere, save, re-run replay. It fails with a non-determinism error. **Revert the edit.**

### 3b. Audit stream

```bash
tail -f feedback/ledger.jsonl
```

Each event is one line: `WORKFLOW_STARTED`, `STEP_SUCCEEDED`, `AGENT_INVOKED`, `AGENT_RESULT`, `HUMAN_TASK_CREATED`, `HUMAN_DECISION`, `COMPENSATION_RUN`, `WORKFLOW_COMPLETED` — all with actor and timestamp.

The Inbox `/api/audit` endpoint exposes the same stream as JSON for tooling.

### ✅ Demonstrates

- bundled operator UI (no custom code)
- custom search attributes power saved views
- replay test as a regression net for deterministic correctness
- immutable audit ledger in the ADR-0004 shape

## 4. Tear down

In the Codespaces sidebar: **Codespaces → Stop current codespace** to pause the billable hours, or **Delete** to release storage.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Inbox shows no tasks but Temporal UI shows running workflows | Search attributes not registered. Verify `--search-attribute` flags in root `package.json` `temporal` script. |
| `pnpm seed` errors with `connection refused` | Temporal server not yet booted; wait 5–10s and retry. |
| Replay test fails with non-determinism error | You edited workflow code in a way that drifts from history. Either revert or, if intentional, use Temporal's patching APIs. |
| Codespaces port doesn't auto-open | Check **Ports** tab in Codespaces — sometimes the port is set to **Private**; right-click → **Port Visibility → Public** (this is a Codespaces config, not the app). |
