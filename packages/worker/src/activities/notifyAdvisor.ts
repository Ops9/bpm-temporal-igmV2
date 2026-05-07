import { Context } from '@temporalio/activity';
import { appendAudit } from '@bpm/shared';

const sentNotifications = new Set<string>();

export async function notifyAdvisor(input: {
  caseId: string;
  advisor: string;
  outcome: 'COMPLETED' | 'CANCELLED';
}): Promise<{ delivered: true; dedupKey: string }> {
  const ctx = Context.current();
  const dedupKey = `${input.caseId}:${input.outcome}`;
  if (sentNotifications.has(dedupKey)) {
    await appendAudit({
      type: 'STEP_SUCCEEDED',
      actor: 'system',
      workflowId: ctx.info.workflowExecution.workflowId,
      caseId: input.caseId,
      payload: { activity: 'notifyAdvisor', dedup: true, dedupKey },
    });
    return { delivered: true, dedupKey };
  }
  sentNotifications.add(dedupKey);
  await appendAudit({
    type: 'STEP_SUCCEEDED',
    actor: 'system',
    workflowId: ctx.info.workflowExecution.workflowId,
    caseId: input.caseId,
    payload: { activity: 'notifyAdvisor', advisor: input.advisor, outcome: input.outcome },
  });
  return { delivered: true, dedupKey };
}
