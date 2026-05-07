# bpm-temporal-igmV2

Temporal-backed deterministic BPM engine with a Next.js HITL inbox and the bundled Temporal Web UI for monitoring. Demo scenario: **IGM KYC/NIGO refresh**.

Three capabilities exercised end-to-end:

1. **Orchestration (durable execution)** — Temporal `kycRefresh` workflow with system + agent activities, HITL gate, saga compensation, idempotent terminal step.
2. **HITL UI / task inbox** — Next.js 14 app reading pending tasks via Temporal queries, resuming via Temporal Updates.
3. **Monitoring / ops UI** — Temporal Web UI on `:8233` with custom search attributes and saved views.

## Quickstart (GitHub Codespaces — recommended)

> No local Node, Docker, or Temporal install required. Everything runs in the cloud devcontainer.

1. Push this repo to your **personal** GitHub account.
2. From the repo page → **Code → Codespaces → Create codespace on main**.
3. Wait ~3 min for `post-create.sh` to install the Temporal CLI, run `pnpm install`, and seed example cases.
4. The Codespaces **Ports** tab will surface three forwarded ports — open them in your browser:
   - **Inbox** → `:3000` (HITL inbox)
   - **Temporal UI** → `:8233` (monitoring)
   - **Temporal gRPC** → `:7233` (worker connection — no UI here)

## Demo walkthrough

See [`docs/RUNBOOK.md`](docs/RUNBOOK.md) for the click-by-click 3-capability demo.

```bash
pnpm dev          # runs temporal + worker + inbox concurrently
pnpm seed         # creates 4 example KYC cases (KYC-001..004)
pnpm test         # runs the determinism replay test
```

## Architecture

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/ADR-0005-temporal-adoption.md`](docs/ADR-0005-temporal-adoption.md).

```
packages/
  shared/   # types, zod schemas, audit-event helper
  worker/   # Temporal workflows + activities + interceptors + seed
  inbox/    # Next.js 14 HITL inbox
```

## Local (non-Codespaces) prerequisites

If you do have admin and want to run locally instead of Codespaces:

- Node.js >= 20
- pnpm >= 9 (`npm i -g pnpm`)
- Temporal CLI (`brew install temporal` / windows download)

```bash
pnpm install
pnpm temporal &           # starts dev server (in-memory)
pnpm register-search-attrs # one-time
pnpm dev                   # worker + inbox
pnpm seed                  # in another shell
```

## License

Internal — IGM Financial.
