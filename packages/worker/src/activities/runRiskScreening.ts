import { createHash } from 'node:crypto';
import { Context } from '@temporalio/activity';
import type { ClientProfile, NigoFlag, ScreeningResult } from '@bpm/shared';
import { appendAudit } from '@bpm/shared';

function seedFromCaseId(caseId: string): number {
  let h = 0;
  for (let i = 0; i < caseId.length; i++) h = (h * 31 + caseId.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function deriveFlags(profile: ClientProfile): NigoFlag[] {
  const flags: NigoFlag[] = [];
  if (profile.address.line1.startsWith('STALE')) flags.push('ADDRESS_MISMATCH');
  if (/^SANCTIONED/.test(profile.legalName)) flags.push('SANCTIONS_HIT');
  if (new Date(profile.govId.expiresOn).getTime() < Date.now() + 30 * 24 * 3600 * 1000)
    flags.push('EXPIRED_DOC');
  return flags;
}

/**
 * Mocked LLM-style screening. Deterministic by caseId so replay tests stay stable;
 * still treated as a *non-deterministic activity* by the workflow contract — the
 * workflow MUST NOT assume anything about its internal pathway.
 *
 * Phase 2 swap-in: real Anthropic Claude Haiku 4.5 call behind USE_REAL_LLM env flag.
 */
export async function runRiskScreening(input: {
  caseId: string;
  profile: ClientProfile;
}): Promise<ScreeningResult> {
  const ctx = Context.current();
  const seed = seedFromCaseId(input.caseId);
  const flags = deriveFlags(input.profile);
  const promptHash = createHash('sha256')
    .update(JSON.stringify({ id: input.profile.clientId, flags }))
    .digest('hex')
    .slice(0, 16);

  await appendAudit({
    type: 'AGENT_INVOKED',
    actor: 'agent',
    workflowId: ctx.info.workflowExecution.workflowId,
    runId: ctx.info.workflowExecution.runId,
    caseId: input.caseId,
    payload: { model: 'mock-haiku-4.5', promptHash, seed, mock: true },
  });

  // simulate non-trivial latency
  await new Promise((r) => setTimeout(r, 250));

  const result: ScreeningResult = {
    decisionId: `screen-${input.caseId}-${seed.toString(16)}`,
    nigoFlags: flags,
    rationale:
      flags.length === 0
        ? 'Profile matches reference data; risk band consistent; no adverse media.'
        : `Detected ${flags.length} NIGO flag(s): ${flags.join(', ')}. Human review required.`,
    modelTrace: { seed, promptHash, tokensIn: 412, tokensOut: 87, latencyMs: 250, mock: true },
  };

  await appendAudit({
    type: 'AGENT_RESULT',
    actor: 'agent',
    workflowId: ctx.info.workflowExecution.workflowId,
    runId: ctx.info.workflowExecution.runId,
    caseId: input.caseId,
    payload: { decisionId: result.decisionId, nigoFlags: result.nigoFlags, mock: true },
  });

  return result;
}
