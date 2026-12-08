import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/serverAuth';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    const res = NextResponse.json(
      { error: 'Authentication required. Please log in with your store credentials.' },
      { status: 401 }
    );
    res.cookies.set(SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 0,
    });
    return res;
  }
  return NextResponse.json({ authenticated: true, user });
}
