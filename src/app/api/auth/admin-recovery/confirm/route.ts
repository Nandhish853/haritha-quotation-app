import { NextRequest, NextResponse } from 'next/server';
import {
  AuthPermissionError,
  checkAuthRateLimit,
  consumeAdminRecoveryToken,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip') || 'local';
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const limit = await checkAuthRateLimit(`recovery-confirm:${clientIp}`, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many recovery attempts. Try again in ${limit.retryAfterSeconds} seconds.` },
        { status: 429, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const body = await req.json();

    // Strictly reject arbitrary accountId / username / role in recovery confirm
    if (
      body?.accountId !== undefined ||
      body?.userId !== undefined ||
      body?.username !== undefined ||
      body?.role !== undefined
    ) {
      return NextResponse.json(
        { error: 'Forbidden: Account identifier or role parameters are not permitted during recovery.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    const portal: 'ADMIN' | 'SUPER_ADMIN' | undefined =
      body?.portal === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : body?.portal === 'ADMIN' ? 'ADMIN' : undefined;

    if (!token || !newPassword) {
      return NextResponse.json(
        { error: 'Recovery token and new password are required.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    await consumeAdminRecoveryToken(token, newPassword, portal);

    return NextResponse.json(
      {
        success: true,
        message: 'Administrator password updated. All prior sessions have been invalidated. Please sign in with your new password.',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json(
      { error: error?.message || 'Password recovery failed.' },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
