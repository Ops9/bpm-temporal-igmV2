import { NextResponse } from 'next/server';
import { listPendingTasks } from '../../../lib/listPendingTasks.js';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const tasks = await listPendingTasks();
  return NextResponse.json({
    count: tasks.length,
    tasks: tasks.map((t) => ({
      workflowId: t.workflowId,
      caseId: t.caseId,
      clientId: t.payload.clientId,
      legalName: t.payload.client.legalName,
      nigoFlags: t.payload.screening.nigoFlags,
    })),
  });
}
