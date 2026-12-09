import { NextRequest, NextResponse } from 'next/server';
import {
  AuthPermissionError,
  deleteSalesPerson,
  getSalesPersonRowById,
  recordAuditLog,
  updateSalesPersonBySuperAdmin,
} from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const updated = await updateSalesPersonBySuperAdmin(auth.user.id, params.id, {
      name: typeof body?.name === 'string' ? body.name : undefined,
      phone: typeof body?.phone === 'string' ? body.phone : undefined,
      email: typeof body?.email === 'string' ? body.email : undefined,
      storeId: typeof body?.storeId === 'string' ? body.storeId : undefined,
      isActive: typeof body?.isActive === 'boolean' ? body.isActive : undefined,
    });

    return NextResponse.json({ success: true, salesPerson: updated });
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const existing = await getSalesPersonRowById(params.id);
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
      metadata: { name: existing?.name || '', storeId: existing?.store_id || '' },
    });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
