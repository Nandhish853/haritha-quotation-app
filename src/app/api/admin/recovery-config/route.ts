import { NextRequest, NextResponse } from 'next/server';
import {
  AuthPermissionError,
  getStoreAccountById,
  updateOwnAdminRecoveryConfig,
} from '@/lib/db';
import { requireAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const account = await getStoreAccountById(auth.user.id);
    if (!account) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    }

    const isSuper = auth.user.role === 'SUPER_ADMIN';
    return NextResponse.json({
      recoveryEmail: account.recoveryEmail || '',
      hasRecoveryKey: !!account.hasRecoveryKey,
      envRecoveryEmailConfigured: isSuper
        ? !!process.env.HARITHA_SUPER_ADMIN_RECOVERY_EMAIL?.trim()
        : !!process.env.HARITHA_ADMIN_RECOVERY_EMAIL?.trim(),
      envRecoveryKeyConfigured: isSuper
        ? !!process.env.HARITHA_SUPER_ADMIN_RECOVERY_KEY?.trim()
        : !!process.env.HARITHA_ADMIN_RECOVERY_KEY?.trim(),
      emailDeliveryConfigured: !!(
        process.env.RESEND_API_KEY?.trim() || process.env.HARITHA_RECOVERY_WEBHOOK_URL?.trim()
      ),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const requestedAccountId = typeof body?.accountId === 'string' ? body.accountId.trim() : '';
    if (requestedAccountId && requestedAccountId !== auth.user.id) {
      return NextResponse.json(
        { error: 'Forbidden: You can only configure recovery settings for your own administrator account.' },
        { status: 403 }
      );
    }

    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const recoveryEmail = typeof body?.recoveryEmail === 'string' ? body.recoveryEmail.trim() : '';
    const recoveryKey = typeof body?.recoveryKey === 'string' ? body.recoveryKey : undefined;

    const updated = await updateOwnAdminRecoveryConfig(auth.user.id, {
      currentPassword,
      recoveryEmail,
      recoveryKey,
    });

    return NextResponse.json({
      success: true,
      recoveryEmail: updated.recoveryEmail || '',
      hasRecoveryKey: !!updated.hasRecoveryKey,
    });
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}
