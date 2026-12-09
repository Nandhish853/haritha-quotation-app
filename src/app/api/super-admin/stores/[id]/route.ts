import { NextRequest, NextResponse } from 'next/server';
import { AuthPermissionError, updateStoreBySuperAdmin } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const updated = await updateStoreBySuperAdmin(auth.user.id, params.id, {
      name: typeof body?.name === 'string' ? body.name : undefined,
      address: typeof body?.address === 'string' ? body.address : undefined,
      phone: typeof body?.phone === 'string' ? body.phone : undefined,
      email: typeof body?.email === 'string' ? body.email : undefined,
      isActive: typeof body?.isActive === 'boolean' ? body.isActive : undefined,
      assignedAdminIds: Array.isArray(body?.assignedAdminIds) ? body.assignedAdminIds : undefined,
    });

    return NextResponse.json({ success: true, store: updated });
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}
