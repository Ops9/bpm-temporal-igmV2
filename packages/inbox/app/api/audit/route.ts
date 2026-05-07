import { NextResponse, type NextRequest } from 'next/server';
import { tailAudit } from '@bpm/shared';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const limit = Number(req.nextUrl.searchParams.get('limit') ?? '50');
  const events = await tailAudit(Number.isFinite(limit) ? limit : 50);
  return NextResponse.json({ count: events.length, events });
}
