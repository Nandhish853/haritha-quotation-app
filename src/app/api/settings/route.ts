import { NextRequest, NextResponse } from 'next/server';
import { getSettings, recordAuditLog, updateSettings } from '@/lib/db';
import { requireAdmin, requireAuth } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;

    const settings = await getSettings();
    return NextResponse.json({ settings });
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
      !auth.user.permissions.includes('MANAGE_SETTINGS')
    ) {
      return NextResponse.json(
        { error: 'Forbidden: Your admin account does not have permission to update settings.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const updated = await updateSettings(body);
    await recordAuditLog({
      actorId: auth.user.id,
      actorUsername: auth.user.username,
      actorRole: auth.user.role,
      action: 'UPDATE_GLOBAL_SETTINGS',
      targetType: 'SETTINGS',
      targetId: '1',
      metadata: { updatedFields: Object.keys(body || {}) },
    });
    return NextResponse.json({ success: true, settings: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
