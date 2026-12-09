import { NextRequest, NextResponse } from 'next/server';
import {
  AuthPermissionError,
  authenticateStoreAccount,
  checkAuthRateLimit,
  clearAuthRateLimit,
  recordAuditLog,
} from '@/lib/db';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'local';
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const ipKey = `login-ip:${clientIp}`;
    const ipLimit = await checkAuthRateLimit(ipKey, 60, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Try again in ${ipLimit.retryAfterSeconds} seconds.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Username and password are required.' },
        { status: 400 }
      );
    }

    const userKey = `login-user:${username.toLowerCase()}`;
    const userLimit = await checkAuthRateLimit(userKey, 15, 15 * 60 * 1000);
    if (!userLimit.allowed) {
      return NextResponse.json(
        { error: `Too many failed attempts for this username. Try again in ${userLimit.retryAfterSeconds} seconds.` },
        { status: 429 }
      );
    }

    const user = await authenticateStoreAccount(username, password);
    if (!user) {
      return NextResponse.json(
        { error: 'Invalid store username or password.' },
        { status: 401 }
      );
    }

    if (user.role === 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Super Admin accounts must sign in through the dedicated /super-admin/login portal.' },
        { status: 403 }
      );
    }

    await clearAuthRateLimit(ipKey);
    await clearAuthRateLimit(userKey);
    await recordAuditLog({
      actorId: user.id,
      actorUsername: user.username,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      targetType: 'SESSION',
      targetId: user.id,
      metadata: { portal: 'STANDARD', storeId: user.storeId },
    });

    const token = await signSessionToken(user);
    const res = NextResponse.json({ success: true, user });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 500;
    return NextResponse.json({ error: error?.message || 'Login failed.' }, { status });
  }
}
