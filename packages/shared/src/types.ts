export type NigoFlag =
  | 'ADDRESS_MISMATCH'
  | 'SANCTIONS_HIT'
  | 'PEP_REVIEW'
  | 'EXPIRED_DOC'
  | 'MISSING_SIGNATURE';

export type KycStage =
  | 'INTAKE'
  | 'SCREENING'
  | 'AWAITING_HUMAN'
  | 'REMEDIATION'
  | 'LOCKING'
  | 'NOTIFY'
  | 'COMPLETED'
  | 'COMPENSATING'
  | 'CANCELLED';

export interface ClientProfile {
  clientId: string;
  legalName: string;
  address: { line1: string; city: string; postalCode: string; country: string };
  govId: { type: 'PASSPORT' | 'DL'; number: string; expiresOn: string };
  riskBand: 'LOW' | 'MEDIUM' | 'HIGH';
  source: 'SALESFORCE' | 'BROADRIDGE' | 'W360';
  retrievedAt: string;
}

export interface ScreeningResult {
  decisionId: string;
  nigoFlags: NigoFlag[];
  rationale: string;
  modelTrace: {
    seed: number;
    promptHash: string;
    tokensIn: number;
    tokensOut: number;
    latencyMs: number;
    mock: boolean;
  };
}

export interface KycCaseInput {
  caseId: string;
  clientId: string;
  requestedBy: string;
  reason: 'ANNUAL_REFRESH' | 'TRIGGER_EVENT' | 'TRANSFER_IN';
}

export interface HumanTaskPayload {
  caseId: string;
  clientId: string;
  client: ClientProfile;
  screening: ScreeningResult;
  formSchema: JsonSchema;
  createdAt: string;
}

export type HumanDecisionVerdict = 'APPROVE' | 'APPROVE_WITH_EDITS' | 'REJECT';

export interface HumanDecision {
  taskId: string;
  caseId: string;
  verdict: HumanDecisionVerdict;
  rationale: string;
  edits?: Partial<ClientProfile>;
  decidedBy: string;
  decidedAt: string;
}

export interface AuditEvent {
  eventId: string;
  ts: string;
  runId?: string;
  workflowId?: string;
  caseId?: string;
  type:
    | 'WORKFLOW_STARTED'
    | 'WORKFLOW_COMPLETED'
    | 'WORKFLOW_FAILED'
    | 'STEP_STARTED'
    | 'STEP_SUCCEEDED'
    | 'STEP_FAILED'
    | 'AGENT_INVOKED'
    | 'AGENT_RESULT'
    | 'HUMAN_TASK_CREATED'
    | 'HUMAN_DECISION'
    | 'COMPENSATION_RUN';
  actor: 'system' | 'agent' | 'user';
  payload: Record<string, unknown>;
}

export type JsonSchema = Record<string, unknown>;

export const TASK_QUEUE = 'kyc-bpm';
