import { NextRequest, NextResponse } from 'next/server';
import { deleteSalesPerson, getSalesPersonRowById, recordAuditLog } from '@/lib/db';
import { canAccessStore, requireAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    if (
      auth.user.role === 'ADMIN' &&
      Array.isArray(auth.user.permissions) &&
      auth.user.permissions.length > 0 &&
      !auth.user.permissions.includes('MANAGE_SALES_PERSONS')
    ) {
      return NextResponse.json(
        { error: 'Forbidden: Your admin account does not have permission to manage sales persons.' },
        { status: 403 }
      );
    }

    const row = await getSalesPersonRowById(params.id);
    if (!row) {
      return NextResponse.json({ error: 'Sales person not found.' }, { status: 404 });
    }
    if (!canAccessStore(auth.user, row.store_id)) {
      return NextResponse.json(
        { error: 'Forbidden: You cannot modify sales persons from an unassigned store.' },
        { status: 403 }
      );
    }

    const deleted = await deleteSalesPerson(params.id);
    if (!deleted) {
      return NextResponse.json({ error: 'Sales person not found.' }, { status: 404 });
    }
    await recordAuditLog({
      actorId: auth.user.id,
      actorUsername: auth.user.username,
      actorRole: auth.user.role,
      action: 'DEACTIVATE_SALES_PERSON',
      targetType: 'SALES_PERSON',
      targetId: params.id,
      metadata: { name: row.name, storeId: row.store_id },
    });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
