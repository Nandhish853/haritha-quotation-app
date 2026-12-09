import { NextRequest, NextResponse } from 'next/server';
import {
  AuthPermissionError,
  getStoreAccountById,
  resetPasswordBySuperAdmin,
  updateAdminBySuperAdmin,
} from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const target = await getStoreAccountById(params.id);
    if (!target) {
      return NextResponse.json({ error: 'Admin account not found.' }, { status: 404 });
    }
    if (target.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Forbidden: Only ADMIN accounts can be edited via Admin Management.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (body?.role && body.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Forbidden: Account role promotion or demotion via API is not permitted.' },
        { status: 403 }
      );
    }

    const updated = await updateAdminBySuperAdmin(auth.user.id, params.id, {
      fullName: typeof body?.fullName === 'string' ? body.fullName : undefined,
      email: typeof body?.email === 'string' ? body.email : undefined,
      isActive: typeof body?.isActive === 'boolean' ? body.isActive : undefined,
      storeScope:
        body?.storeScope === 'ALL' || body?.storeScope === 'ASSIGNED' ? body.storeScope : undefined,
      assignedStoreIds: Array.isArray(body?.assignedStoreIds) ? body.assignedStoreIds : undefined,
      permissions: Array.isArray(body?.permissions) ? body.permissions : undefined,
      recoveryEmail:
        body?.recoveryEmail === null
          ? null
          : typeof body?.recoveryEmail === 'string'
            ? body.recoveryEmail
            : undefined,
    });

    return NextResponse.json({ success: true, admin: updated });
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    const newUsername = typeof body?.newUsername === 'string' ? body.newUsername.trim() : undefined;

    if (!newPassword && !newUsername) {
      return NextResponse.json(
        { error: 'Provide a new password or username to reset.' },
        { status: 400 }
      );
    }

    const updated = await resetPasswordBySuperAdmin(auth.user.id, params.id, { newPassword, newUsername });
    return NextResponse.json({ success: true, account: updated });
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}
