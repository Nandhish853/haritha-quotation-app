import { NextRequest, NextResponse } from 'next/server';
import {
  AuthPermissionError,
  createAdminBySuperAdmin,
  getAllStoreAccounts,
} from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const admins = await getAllStoreAccounts('ADMIN');
    return NextResponse.json({ admins });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();

    // Explicitly block any attempt to create a SUPER_ADMIN via API
    if (body?.role && body.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Forbidden: Only ADMIN accounts can be provisioned via Admin Management.' },
        { status: 403 }
      );
    }

    const admin = await createAdminBySuperAdmin(auth.user.id, {
      username: typeof body?.username === 'string' ? body.username : '',
      password: typeof body?.password === 'string' ? body.password : '',
      fullName: typeof body?.fullName === 'string' ? body.fullName : undefined,
      email: typeof body?.email === 'string' ? body.email : undefined,
      storeScope: body?.storeScope === 'ASSIGNED' ? 'ASSIGNED' : 'ALL',
      assignedStoreIds: Array.isArray(body?.assignedStoreIds) ? body.assignedStoreIds : undefined,
      permissions: Array.isArray(body?.permissions) ? body.permissions : undefined,
      recoveryEmail: typeof body?.recoveryEmail === 'string' ? body.recoveryEmail : undefined,
    });

    return NextResponse.json({ success: true, admin }, { status: 201 });
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}
