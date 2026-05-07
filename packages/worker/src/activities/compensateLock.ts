import { Context } from '@temporalio/activity';
import { appendAudit } from '@bpm/shared';

export async function compensateLock(input: { caseId: string; clientId: string; reason: string }): Promise<void> {
  const ctx = Context.current();
  await appendAudit({
    type: 'COMPENSATION_RUN',
    actor: 'system',
    workflowId: ctx.info.workflowExecution.workflowId,
    caseId: input.caseId,
    payload: { activity: 'compensateLock', clientId: input.clientId, reason: input.reason },
  });
}
