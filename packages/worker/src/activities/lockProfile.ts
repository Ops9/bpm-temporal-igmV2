import { Context } from '@temporalio/activity';
import type { ClientProfile } from '@bpm/shared';
import { appendAudit } from '@bpm/shared';

const successCounter = new Map<string, number>();
const lockedProfiles = new Set<string>();

/**
 * Idempotent lock with synthetic transient failure for KYC-004:
 * fails on attempt 1 and 2, succeeds on attempt 3 — exercises Temporal's
 * built-in activity retry policy.
 */
export async function lockProfile(input: { caseId: string; profile: ClientProfile }): Promise<{ locked: true; lockId: string }> {
  const ctx = Context.current();
  const idemKey = `${input.caseId}:${input.profile.clientId}`;

  if (lockedProfiles.has(idemKey)) {
    await appendAudit({
      type: 'STEP_SUCCEEDED',
      actor: 'system',
      workflowId: ctx.info.workflowExecution.workflowId,
      caseId: input.caseId,
      payload: { activity: 'lockProfile', idempotent: true, idemKey },
    });
    return { locked: true, lockId: idemKey };
  }

  const isFlaky = input.caseId === 'KYC-004';
  if (isFlaky) {
    const attempts = (successCounter.get(idemKey) ?? 0) + 1;
    successCounter.set(idemKey, attempts);
    if (attempts < 3) {
      await appendAudit({
        type: 'STEP_FAILED',
        actor: 'system',
        workflowId: ctx.info.workflowExecution.workflowId,
        caseId: input.caseId,
        payload: { activity: 'lockProfile', attempt: attempts, transient: true },
      });
      throw new Error(`Transient lock contention (attempt ${attempts}); retry`);
    }
  }

  lockedProfiles.add(idemKey);
  await appendAudit({
    type: 'STEP_SUCCEEDED',
    actor: 'system',
    workflowId: ctx.info.workflowExecution.workflowId,
    caseId: input.caseId,
    payload: { activity: 'lockProfile', idemKey },
  });
  return { locked: true, lockId: idemKey };
}
