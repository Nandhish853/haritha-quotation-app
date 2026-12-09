import { NextRequest, NextResponse } from 'next/server';
import { getAuditLogs } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    const limitParam = parseInt(searchParams.get('limit') || '100', 10);
    const actorId = searchParams.get('actorId') || undefined;
    const action = searchParams.get('action') || undefined;

    const logs = await getAuditLogs({
      limit: Number.isFinite(limitParam) ? limitParam : 100,
      actorId,
      action,
    });

    return NextResponse.json({ logs });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
