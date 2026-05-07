import 'server-only';
import { getTemporalClient } from './temporal.js';
import type { HumanTaskPayload } from '@bpm/shared';

export interface PendingTask {
  workflowId: string;
  runId: string;
  caseId: string;
  payload: HumanTaskPayload;
}

export async function listPendingTasks(): Promise<PendingTask[]> {
  const client = await getTemporalClient();
  const tasks: PendingTask[] = [];

  // Query workflows with pendingHumanTask=true via the visibility list API
  const it = client.workflow.list({
    query: 'pendingHumanTask = true AND ExecutionStatus = "Running"',
  });

  for await (const desc of it) {
    const handle = client.workflow.getHandle(desc.workflowId, desc.runId);
    try {
      const payload = await handle.query<HumanTaskPayload | null>('pendingHumanTask');
      if (payload) {
        tasks.push({
          workflowId: desc.workflowId,
          runId: desc.runId,
          caseId: payload.caseId,
          payload,
        });
      }
    } catch {
      // workflow may have moved past the gate between list and query — skip
    }
  }

  return tasks;
}
