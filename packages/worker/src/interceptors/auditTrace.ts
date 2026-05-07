import type { InjectedSinks, Sinks } from '@temporalio/worker';
import type { AuditEvent } from '@bpm/shared';
import { appendAudit } from '@bpm/shared';

export interface AuditSinks extends Sinks {
  audit: {
    log(
      event: Omit<AuditEvent, 'eventId' | 'ts' | 'workflowId' | 'runId'> &
        Partial<Pick<AuditEvent, 'workflowId' | 'runId'>>,
    ): void;
  };
}

/**
 * Worker-side sink: workflow code calls `sinks.audit.log(...)` and the
 * call is dispatched here, OUTSIDE the workflow's deterministic isolate.
 * Replay-safe: sink fns receive a `WorkflowInfo` argument that includes
 * `isReplaying` — we suppress writes during replay so history stays clean.
 */
export const auditSinks: InjectedSinks<AuditSinks> = {
  audit: {
    log: {
      fn: (info, event) => {
        if (info.isReplaying) return;
        // appendAudit returns a promise; sinks are fire-and-forget here
        void appendAudit({
          ...event,
          workflowId: info.workflowId,
          runId: info.runId,
        });
      },
      callDuringReplay: false,
    },
  },
};
