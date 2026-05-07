import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import * as activities from '../src/activities/index.js';
import { auditSinks } from '../src/interceptors/auditTrace.js';
import { kycRefreshWorkflow } from '../src/workflows/index.js';
import { TASK_QUEUE } from '@bpm/shared';

describe('kycRefreshWorkflow — happy path', () => {
  it('completes deterministically for KYC-001 (clean profile)', async () => {
    const env = await TestWorkflowEnvironment.createTimeSkipping();
    try {
      const worker = await Worker.create({
        connection: env.nativeConnection,
        taskQueue: TASK_QUEUE,
        workflowsPath: fileURLToPath(new URL('../src/workflows/index.ts', import.meta.url)),
        activities,
        sinks: auditSinks,
      });

      const result = await worker.runUntil(
        env.client.workflow.execute(kycRefreshWorkflow, {
          workflowId: 'replay-test-kyc-001',
          taskQueue: TASK_QUEUE,
          args: [
            {
              caseId: 'KYC-001',
              clientId: 'C-1001',
              requestedBy: 'advisor.alice@igm.example',
              reason: 'ANNUAL_REFRESH',
            },
          ],
        }),
      );

      expect(result.outcome).toBe('COMPLETED');
      expect(result.caseId).toBe('KYC-001');
      expect(result.humanDecision).toBeUndefined();
    } finally {
      await env.teardown();
    }
  }, 30_000);
});

describe('kycRefreshWorkflow — HITL approve-with-edits', () => {
  it('resumes after Update for KYC-002 (NIGO ADDRESS_MISMATCH)', async () => {
    const env = await TestWorkflowEnvironment.createTimeSkipping();
    try {
      const worker = await Worker.create({
        connection: env.nativeConnection,
        taskQueue: TASK_QUEUE,
        workflowsPath: fileURLToPath(new URL('../src/workflows/index.ts', import.meta.url)),
        activities,
        sinks: auditSinks,
      });

      const handle = await env.client.workflow.start(kycRefreshWorkflow, {
        workflowId: 'replay-test-kyc-002',
        taskQueue: TASK_QUEUE,
        args: [
          {
            caseId: 'KYC-002',
            clientId: 'C-1002',
            requestedBy: 'advisor.bob@igm.example',
            reason: 'TRIGGER_EVENT',
          },
        ],
      });

      const result = await worker.runUntil(async () => {
        // Wait until the workflow exposes its pending task, then submit a decision
        let pending = null;
        for (let i = 0; i < 30 && pending === null; i++) {
          await new Promise((r) => setTimeout(r, 100));
          pending = await handle.query('pendingHumanTask').catch(() => null);
        }
        await handle.executeUpdate('submitHumanDecision', {
          args: [
            {
              taskId: 'task-test-002',
              caseId: 'KYC-002',
              verdict: 'APPROVE_WITH_EDITS',
              rationale: 'Updated address per client phone confirmation.',
              edits: { address: { line1: '88 Bay St' } },
              decidedBy: 'reviewer.test@igm.example',
              decidedAt: new Date().toISOString(),
            },
          ],
        });
        return handle.result();
      });

      expect(result.outcome).toBe('COMPLETED');
      expect(result.humanDecision?.verdict).toBe('APPROVE_WITH_EDITS');
      expect(result.finalProfile.address.line1).toBe('88 Bay St');
    } finally {
      await env.teardown();
    }
  }, 30_000);
});
