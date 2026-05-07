import { NextResponse, type NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getTemporalClient } from '../../../../../lib/temporal.js';
import { HumanDecisionSchema } from '@bpm/shared';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: { id: string };
}

export async function POST(req: NextRequest, ctx: RouteContext): Promise<NextResponse> {
  const workflowId = decodeURIComponent(ctx.params.id);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const decision = {
    taskId: typeof body.taskId === 'string' ? body.taskId : `task-${randomUUID()}`,
    caseId: body.caseId,
    verdict: body.verdict,
    rationale: body.rationale,
    edits: body.edits,
    decidedBy: body.decidedBy,
    decidedAt: new Date().toISOString(),
  };

  const parsed = HumanDecisionSchema.safeParse(decision);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid decision', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const client = await getTemporalClient();
  const handle = client.workflow.getHandle(workflowId);

  try {
    const result = await handle.executeUpdate('submitHumanDecision', { args: [parsed.data] });
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'update failed' },
      { status: 409 },
    );
  }
}
