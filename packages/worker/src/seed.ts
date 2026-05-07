import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client, Connection } from '@temporalio/client';
import { kycRefreshWorkflow } from './workflows/index.js';
import { TASK_QUEUE } from '@bpm/shared';
import type { KycCaseInput } from '@bpm/shared';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function loadFixtures(): Promise<KycCaseInput[]> {
  const dir = resolve(__dirname, 'fixtures', 'clients');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  const cases: KycCaseInput[] = [];
  for (const f of files) {
    const raw = await readFile(resolve(dir, f), 'utf8');
    const j = JSON.parse(raw) as KycCaseInput;
    cases.push({ caseId: j.caseId, clientId: j.clientId, requestedBy: j.requestedBy, reason: j.reason });
  }
  return cases;
}

async function main(): Promise<void> {
  const connection = await Connection.connect({ address: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233' });
  const client = new Client({ connection, namespace: process.env.TEMPORAL_NAMESPACE ?? 'default' });

  const cases = await loadFixtures();
  console.log(`[seed] starting ${cases.length} workflows on queue=${TASK_QUEUE}`);

  for (const c of cases) {
    const handle = await client.workflow.start(kycRefreshWorkflow, {
      taskQueue: TASK_QUEUE,
      workflowId: `kyc-${c.caseId}`,
      args: [c],
      searchAttributes: {
        caseId: [c.caseId],
        kycStage: ['INTAKE'],
        pendingHumanTask: [false],
      },
    });
    console.log(`  [seed] started ${handle.workflowId}`);
  }

  await connection.close();
  console.log('[seed] done. Open the Temporal UI on :8233 and the Inbox on :3000.');
}

main().catch((err) => {
  console.error('[seed] failed', err);
  process.exit(1);
});
