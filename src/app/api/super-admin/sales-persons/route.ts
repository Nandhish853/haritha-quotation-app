import { NextRequest, NextResponse } from 'next/server';
import {
  AuthPermissionError,
  createSalesPerson,
  getAllSalesPersonsWithPerformance,
  recordAuditLog,
  resolveStoreInput,
} from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    const storeIdFilter = (searchParams.get('storeId') || '').trim();

    let salesPersons = await getAllSalesPersonsWithPerformance();
    if (storeIdFilter) {
      salesPersons = salesPersons.filter((sp) => sp.storeId === storeIdFilter);
    }

    return NextResponse.json({ salesPersons });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const storeRaw = body?.storeId || body?.store;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';

    const resolved = await resolveStoreInput(storeRaw);
    if (!resolved) {
      return NextResponse.json({ error: 'Valid store is required.' }, { status: 400 });
    }
    if (!name) {
      return NextResponse.json({ error: 'Sales person name is required.' }, { status: 400 });
    }

    const salesPerson = await createSalesPerson(resolved.id, name, { phone, email });
    await recordAuditLog({
      actorId: auth.user.id,
      actorUsername: auth.user.username,
      actorRole: auth.user.role,
      action: 'CREATE_SALES_PERSON',
      targetType: 'SALES_PERSON',
      targetId: salesPerson.id,
      metadata: { name: salesPerson.name, storeId: salesPerson.storeId },
    });

    return NextResponse.json({ success: true, salesPerson }, { status: 201 });
  } catch (error: any) {
    const status = error instanceof AuthPermissionError ? error.status : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}
