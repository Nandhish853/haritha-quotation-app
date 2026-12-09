import { NextRequest, NextResponse } from 'next/server';
import { getAdminRecoveryAvailability } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const portal = searchParams.get('portal') === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN';
  const status = await getAdminRecoveryAvailability(portal);
  return NextResponse.json(status, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
