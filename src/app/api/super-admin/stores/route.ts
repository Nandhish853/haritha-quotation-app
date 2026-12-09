import { NextRequest, NextResponse } from 'next/server';
import {
  AuthPermissionError,
  createStoreBySuperAdmin,
  getAllStores,
} from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const stores = await getAllStores(true);
    return NextResponse.json({ stores });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const store = await createStoreBySuperAdmin(auth.user.id, {
      name: typeof body?.name === 'string' ? body.name : '',
      address: typeof body?.address === 'string' ? body.address : '',
      phone: typeof body?.phone === 'string' ? body.phone : '',
      email: typeof body?.email === 'string' ? body.email : '',
      initialUsername: typeof body?.initialUsername === 'string' ? body.initialUsername : undefined,
      initialPassword: typeof body?.initialPassword === 'string' ? body.initialPassword : undefined,
    });

    return NextResponse.json({ success: true, store }, { status: 201 });
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}
