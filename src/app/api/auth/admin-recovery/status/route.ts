import { NextResponse } from 'next/server';
import { getAdminRecoveryAvailability } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const status = getAdminRecoveryAvailability();
  return NextResponse.json(status, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
