import { Context } from '@temporalio/activity';
import type { ClientProfile, HumanDecision } from '@bpm/shared';
import { appendAudit } from '@bpm/shared';

const idempotencyCache = new Map<string, ClientProfile>();

export async function applyRemediation(input: {
  caseId: string;
  profile: ClientProfile;
  decision: HumanDecision;
}): Promise<ClientProfile> {
  const ctx = Context.current();
  const idemKey = `${input.caseId}:${input.decision.taskId}`;
  const cached = idempotencyCache.get(idemKey);
  if (cached) {
    await appendAudit({
      type: 'STEP_SUCCEEDED',
      actor: 'system',
      workflowId: ctx.info.workflowExecution.workflowId,
      caseId: input.caseId,
      payload: { activity: 'applyRemediation', idempotent: true, idemKey },
    });
    return cached;
  }

  const updated: ClientProfile = {
    ...input.profile,
    ...(input.decision.edits?.legalName ? { legalName: input.decision.edits.legalName } : {}),
    ...(input.decision.edits?.address
      ? { address: { ...input.profile.address, ...input.decision.edits.address } }
      : {}),
  };
  idempotencyCache.set(idemKey, updated);

  await appendAudit({
    type: 'STEP_SUCCEEDED',
    actor: 'system',
    workflowId: ctx.info.workflowExecution.workflowId,
    caseId: input.caseId,
    payload: { activity: 'applyRemediation', editsApplied: !!input.decision.edits, idemKey },
  });

  return updated;
}
