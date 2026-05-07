import { fileURLToPath } from 'node:url';
import { Connection, Client } from '@temporalio/client';
import { Worker } from '@temporalio/worker';

/**
 * CLI: pnpm replay <workflowId> [runId]
 * Pulls the workflow's history from the running Temporal server and replays it
 * against the *current* workflow code. Fails loudly on any non-determinism.
 */
async function main(): Promise<void> {
  const workflowId = process.argv[2];
  const runId = process.argv[3];
  if (!workflowId) {
    console.error('usage: pnpm replay <workflowId> [runId]');
    process.exit(2);
  }

  const connection = await Connection.connect({ address: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233' });
  const client = new Client({ connection, namespace: process.env.TEMPORAL_NAMESPACE ?? 'default' });
  const handle = client.workflow.getHandle(workflowId, runId);

  const history = await handle.fetchHistory();
  console.log(`[replay] fetched ${history.events?.length ?? 0} events for ${workflowId}`);

  await Worker.runReplayHistory(
    {
      workflowsPath: fileURLToPath(new URL('./workflows/index.ts', import.meta.url)),
    },
    history,
    workflowId,
  );
  console.log('[replay] OK — workflow replays deterministically against current code');
  await connection.close();
}

main().catch((err) => {
  console.error('[replay] FAILED', err);
  process.exit(1);
});
