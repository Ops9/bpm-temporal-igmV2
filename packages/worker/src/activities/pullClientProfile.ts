import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Context } from '@temporalio/activity';
import type { ClientProfile } from '@bpm/shared';
import { appendAudit } from '@bpm/shared';

const __dirname = dirname(fileURLToPath(import.meta.url));

export async function pullClientProfile(input: { caseId: string; clientId: string }): Promise<ClientProfile> {
  const { caseId, clientId } = input;
  const ctx = Context.current();
  const fixturePath = resolve(__dirname, '..', 'fixtures', 'clients', `${caseId}.json`);
  const raw = await readFile(fixturePath, 'utf8');
  const fixture = JSON.parse(raw) as { _profile: Omit<ClientProfile, 'clientId' | 'source' | 'retrievedAt'> };

  const profile: ClientProfile = {
    clientId,
    ...fixture._profile,
    source: 'SALESFORCE',
    retrievedAt: new Date().toISOString(),
  };

  await appendAudit({
    type: 'STEP_SUCCEEDED',
    actor: 'system',
    workflowId: ctx.info.workflowExecution.workflowId,
    runId: ctx.info.workflowExecution.runId,
    caseId,
    payload: { activity: 'pullClientProfile', clientId, source: profile.source },
  });

  return profile;
}
