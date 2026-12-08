import { NextRequest, NextResponse } from 'next/server';
import { authenticateStoreAccount } from '@/lib/db';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Username and password are required.' },
        { status: 400 }
      );
    }

    const user = authenticateStoreAccount(username, password);
    if (!user) {
      return NextResponse.json(
        { error: 'Invalid store username or password.' },
        { status: 401 }
      );
    }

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
    return NextResponse.json({ error: error?.message || 'Login failed.' }, { status: 500 });
  }
}
