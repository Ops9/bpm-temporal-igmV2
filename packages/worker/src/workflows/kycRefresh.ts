import {
  proxyActivities,
  proxySinks,
  defineUpdate,
  defineQuery,
  setHandler,
  condition,
  upsertSearchAttributes,
  log,
  ApplicationFailure,
} from '@temporalio/workflow';
import type * as activities from '../activities/index.js';
import type { AuditSinks } from '../interceptors/auditTrace.js';
import type {
  ClientProfile,
  HumanDecision,
  HumanTaskPayload,
  KycCaseInput,
  ScreeningResult,
} from '@bpm/shared';
import { HUMAN_FORM_SCHEMA } from '@bpm/shared';

const { audit } = proxySinks<AuditSinks>();

const {
  pullClientProfile,
  runRiskScreening,
  applyRemediation,
  lockProfile,
  compensateLock,
  notifyAdvisor,
} = proxyActivities<typeof activities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    initialInterval: '1s',
    backoffCoefficient: 2,
    maximumAttempts: 5,
    nonRetryableErrorTypes: ['ValidationError'],
  },
});

export const submitHumanDecisionUpdate = defineUpdate<
  { ok: true; verdict: HumanDecision['verdict'] },
  [HumanDecision]
>('submitHumanDecision');

export const pendingHumanTaskQuery = defineQuery<HumanTaskPayload | null>('pendingHumanTask');

export interface KycWorkflowResult {
  caseId: string;
  outcome: 'COMPLETED' | 'CANCELLED';
  finalProfile: ClientProfile;
  decisionId: string;
  humanDecision?: HumanDecision;
}

export async function kycRefreshWorkflow(input: KycCaseInput): Promise<KycWorkflowResult> {
  log.info('KYC refresh starting', { caseId: input.caseId });
  audit.log({ type: 'WORKFLOW_STARTED', actor: 'system', caseId: input.caseId, payload: { input } });

  upsertSearchAttributes({
    caseId: [input.caseId],
    kycStage: ['INTAKE'],
    pendingHumanTask: [false],
  });

  // Step 1: pull profile
  upsertSearchAttributes({ kycStage: ['SCREENING'] });
  const profile = await pullClientProfile({ caseId: input.caseId, clientId: input.clientId });

  // Step 2: agent / non-deterministic activity
  const screening: ScreeningResult = await runRiskScreening({
    caseId: input.caseId,
    profile,
  });

  let workingProfile = profile;
  let humanDecision: HumanDecision | undefined;

  // Step 3: HITL gate (only if NIGO flagged)
  if (screening.nigoFlags.length > 0) {
    upsertSearchAttributes({ kycStage: ['AWAITING_HUMAN'], pendingHumanTask: [true] });
    audit.log({
      type: 'HUMAN_TASK_CREATED',
      actor: 'system',
      caseId: input.caseId,
      payload: { nigoFlags: screening.nigoFlags },
    });

    const taskPayload: HumanTaskPayload = {
      caseId: input.caseId,
      clientId: input.clientId,
      client: profile,
      screening,
      formSchema: HUMAN_FORM_SCHEMA,
      createdAt: new Date(0).toISOString(), // not used for logic; deterministic placeholder
    };

    setHandler(pendingHumanTaskQuery, () => taskPayload);

    let received: HumanDecision | undefined;
    setHandler(submitHumanDecisionUpdate, (decision) => {
      received = decision;
      audit.log({
        type: 'HUMAN_DECISION',
        actor: 'user',
        caseId: input.caseId,
        payload: {
          taskId: decision.taskId,
          verdict: decision.verdict,
          decidedBy: decision.decidedBy,
        },
      });
      return { ok: true, verdict: decision.verdict };
    }, {
      validator: (decision) => {
        if (decision.caseId !== input.caseId) {
          throw ApplicationFailure.create({ type: 'ValidationError', message: 'caseId mismatch' });
        }
        if (!decision.rationale || decision.rationale.trim().length < 3) {
          throw ApplicationFailure.create({
            type: 'ValidationError',
            message: 'Rationale required (>=3 chars)',
          });
        }
      },
    });

    // Wait up to 7 days for a decision
    const got = await condition(() => received !== undefined, '7 days');
    if (!got || !received) {
      upsertSearchAttributes({ kycStage: ['CANCELLED'], pendingHumanTask: [false] });
      throw ApplicationFailure.create({ type: 'TimeoutError', message: 'Human decision timed out' });
    }
    humanDecision = received;

    upsertSearchAttributes({ pendingHumanTask: [false] });

    if (humanDecision.verdict === 'REJECT') {
      upsertSearchAttributes({ kycStage: ['COMPENSATING'] });
      await compensateLock({
        caseId: input.caseId,
        clientId: input.clientId,
        reason: humanDecision.rationale,
      });
      await notifyAdvisor({
        caseId: input.caseId,
        advisor: input.requestedBy,
        outcome: 'CANCELLED',
      });
      upsertSearchAttributes({ kycStage: ['CANCELLED'] });
      audit.log({ type: 'WORKFLOW_COMPLETED', actor: 'system', caseId: input.caseId, payload: { outcome: 'CANCELLED', reason: 'human_reject' } });
      return {
        caseId: input.caseId,
        outcome: 'CANCELLED',
        finalProfile: profile,
        decisionId: screening.decisionId,
        humanDecision,
      };
    }

    if (humanDecision.verdict === 'APPROVE_WITH_EDITS') {
      upsertSearchAttributes({ kycStage: ['REMEDIATION'] });
      workingProfile = await applyRemediation({
        caseId: input.caseId,
        profile,
        decision: humanDecision,
      });
    }
  }

  // Step 4-6: lock + notify (saga compensates if lock fails after retries)
  upsertSearchAttributes({ kycStage: ['LOCKING'] });
  try {
    await lockProfile({ caseId: input.caseId, profile: workingProfile });
  } catch (err) {
    upsertSearchAttributes({ kycStage: ['COMPENSATING'] });
    await compensateLock({
      caseId: input.caseId,
      clientId: input.clientId,
      reason: err instanceof Error ? err.message : 'lock failed after retries',
    });
    await notifyAdvisor({
      caseId: input.caseId,
      advisor: input.requestedBy,
      outcome: 'CANCELLED',
    });
    upsertSearchAttributes({ kycStage: ['CANCELLED'] });
    return {
      caseId: input.caseId,
      outcome: 'CANCELLED',
      finalProfile: workingProfile,
      decisionId: screening.decisionId,
      ...(humanDecision !== undefined ? { humanDecision } : {}),
    };
  }

  upsertSearchAttributes({ kycStage: ['NOTIFY'] });
  await notifyAdvisor({
    caseId: input.caseId,
    advisor: input.requestedBy,
    outcome: 'COMPLETED',
  });

  upsertSearchAttributes({ kycStage: ['COMPLETED'] });
  audit.log({ type: 'WORKFLOW_COMPLETED', actor: 'system', caseId: input.caseId, payload: { outcome: 'COMPLETED' } });
  return {
    caseId: input.caseId,
    outcome: 'COMPLETED',
    finalProfile: workingProfile,
    decisionId: screening.decisionId,
    ...(humanDecision !== undefined ? { humanDecision } : {}),
  };
}
