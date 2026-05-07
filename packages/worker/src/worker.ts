import { fileURLToPath } from 'node:url';
import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from './activities/index.js';
import { auditSinks } from './interceptors/auditTrace.js';
import { TASK_QUEUE } from '@bpm/shared';

const TEMPORAL_ADDRESS = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
const NAMESPACE = process.env.TEMPORAL_NAMESPACE ?? 'default';

async function run(): Promise<void> {
  const connection = await NativeConnection.connect({ address: TEMPORAL_ADDRESS });
  try {
    const worker = await Worker.create({
      connection,
      namespace: NAMESPACE,
      taskQueue: TASK_QUEUE,
      workflowsPath: fileURLToPath(new URL('./workflows/index.ts', import.meta.url)),
      activities,
      sinks: auditSinks,
    });

    console.log(`[worker] connected ${TEMPORAL_ADDRESS} ns=${NAMESPACE} queue=${TASK_QUEUE}`);
    await worker.run();
  } finally {
    await connection.close();
  }
}

run().catch((err) => {
  console.error('[worker] fatal', err);
  process.exit(1);
});
