import { NextRequest, NextResponse } from 'next/server';
import { AuthPermissionError, changeOwnAdminPassword } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();

    // Prevent API manipulation trying to target a different account or admin
    const requestedAccountId = typeof body?.accountId === 'string' ? body.accountId.trim() : '';
    const requestedTargetId = typeof body?.targetAccountId === 'string' ? body.targetAccountId.trim() : '';
    const requestedUserId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    const requestedUsername = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';

    if (
      (requestedAccountId && requestedAccountId !== auth.user.id) ||
      (requestedTargetId && requestedTargetId !== auth.user.id) ||
      (requestedUserId && requestedUserId !== auth.user.id) ||
      (requestedUsername && requestedUsername !== auth.user.username.toLowerCase())
    ) {
      return NextResponse.json(
        { error: 'Forbidden: You may only change your own administrator password.' },
        { status: 403 }
      );
    }

    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: 'Current password and new password are required.' },
        { status: 400 }
      );
    }

    const updatedUser = await changeOwnAdminPassword(auth.user.id, currentPassword, newPassword);
    const rotatedToken = await signSessionToken(updatedUser);

    const res = NextResponse.json({
      success: true,
      message: 'Your administrator password has been updated. All previous sessions were invalidated.',
      user: updatedUser,
    });
    res.cookies.set(SESSION_COOKIE_NAME, rotatedToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error?.message || 'Failed to change password.' }, { status });
  }
}
