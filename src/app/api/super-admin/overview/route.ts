import { NextRequest, NextResponse } from 'next/server';
import { getSystemOverviewStats } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const overview = await getSystemOverviewStats();
    return NextResponse.json({ overview });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
