#!/usr/bin/env bash
set -euo pipefail

echo "==> [1/5] Installing Temporal CLI into the Codespaces container"
curl -sSf https://temporal.download/cli.sh | sh
# the installer drops the binary in ~/.temporalio/bin
SHELL_RC="${HOME}/.bashrc"
if ! grep -q 'temporalio/bin' "$SHELL_RC"; then
  echo 'export PATH="$HOME/.temporalio/bin:$PATH"' >> "$SHELL_RC"
fi
export PATH="$HOME/.temporalio/bin:$PATH"
temporal --version || { echo "Temporal CLI install failed"; exit 1; }

echo "==> [2/5] Installing pnpm dependencies"
pnpm install --frozen-lockfile=false

echo "==> [3/5] Building shared + worker packages"
pnpm --filter @bpm/shared run build
pnpm --filter @bpm/worker run build

echo "==> [4/5] Preparing audit log directory"
mkdir -p ./feedback
touch ./feedback/ledger.jsonl

echo "==> [5/5] Done."
cat <<'BANNER'

  bpm-temporal-igmV2 is ready.

  The "stack" task starts on attach (Temporal + Worker + Inbox concurrently).
  Once running, open the Codespaces "Ports" tab:

    Inbox (HITL)  -> port 3000
    Temporal UI   -> port 8233

  Seed example KYC cases:        pnpm seed
  Run the replay determinism test:  pnpm test

BANNER
