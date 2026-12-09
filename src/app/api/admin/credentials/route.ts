import { NextRequest, NextResponse } from 'next/server';
import {
  AuthPermissionError,
  getStoreAccountsByAssignedStoreIds,
  resetStoreAccountByAdmin,
} from '@/lib/db';
import { getAuthorizedStoreIds, requireAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    // Respect assigned store scope for scoped ADMIN accounts; SUPER_ADMIN and ALL-scope ADMIN see all store accounts.
    // Never expose ADMIN or SUPER_ADMIN accounts via this endpoint.
    const allowedStoreIds = getAuthorizedStoreIds(auth.user);
    const accounts = await getStoreAccountsByAssignedStoreIds(allowedStoreIds);
    return NextResponse.json({ accounts });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    if (
      auth.user.role === 'ADMIN' &&
      Array.isArray(auth.user.permissions) &&
      auth.user.permissions.length > 0 &&
      !auth.user.permissions.includes('MANAGE_STORE_CREDENTIALS')
    ) {
      return NextResponse.json(
        { error: 'Forbidden: Your admin account does not have store credential management permission.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const accountId = typeof body?.accountId === 'string' ? body.accountId.trim() : '';
    const newUsername = typeof body?.newUsername === 'string' ? body.newUsername.trim() : undefined;
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : undefined;

    if (!accountId) {
      return NextResponse.json({ error: 'Account ID is required.' }, { status: 400 });
    }
    if (!newUsername && !newPassword) {
      return NextResponse.json(
        { error: 'Provide a new username or a new password to update.' },
        { status: 400 }
      );
    }

    const updated = await resetStoreAccountByAdmin(auth.user.id, accountId, { newUsername, newPassword });
    return NextResponse.json({ success: true, account: updated });
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}
