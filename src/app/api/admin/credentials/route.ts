import { NextRequest, NextResponse } from 'next/server';
import { getAllStoreAccounts, updateStoreAccountCredentials } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const accounts = getAllStoreAccounts();
    return NextResponse.json({ accounts });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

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

    const updated = updateStoreAccountCredentials(accountId, { newUsername, newPassword });
    return NextResponse.json({ success: true, account: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
