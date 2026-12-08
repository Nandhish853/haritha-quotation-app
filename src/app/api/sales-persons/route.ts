import { NextRequest, NextResponse } from 'next/server';
import { createSalesPerson, getSalesPersonsByStore } from '@/lib/db';
import { resolveCanonicalStore } from '@/lib/types';
import { requireAdmin, requireAuth } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;
    const { user } = auth;

    const { searchParams } = new URL(req.url);
    const requestedStoreRaw = searchParams.get('storeId') || searchParams.get('store');

    if (user.role === 'STORE') {
      if (!user.storeId) {
        return NextResponse.json({ error: 'Forbidden: Store assignment missing.' }, { status: 403 });
      }
      if (requestedStoreRaw && requestedStoreRaw.trim()) {
        const resolved = resolveCanonicalStore(requestedStoreRaw);
        if (!resolved || resolved.id !== user.storeId) {
          return NextResponse.json(
            { error: 'Forbidden: Cannot access sales persons assigned to another store.' },
            { status: 403 }
          );
        }
      }
      const salesPersons = getSalesPersonsByStore(user.storeId);
      return NextResponse.json({ salesPersons, storeId: user.storeId });
    }

    // ADMIN role
    let targetStoreId = undefined;
    if (requestedStoreRaw && requestedStoreRaw.trim()) {
      const resolved = resolveCanonicalStore(requestedStoreRaw);
      if (!resolved) {
        return NextResponse.json({ error: 'Invalid store filter.' }, { status: 400 });
      }
      targetStoreId = resolved.id;
    }
    const salesPersons = getSalesPersonsByStore(targetStoreId);
    return NextResponse.json({ salesPersons, storeId: targetStoreId || null });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const storeRaw = body?.storeId || body?.store;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';

    const resolved = resolveCanonicalStore(storeRaw);
    if (!resolved) {
      return NextResponse.json({ error: 'Valid store is required.' }, { status: 400 });
    }
    if (!name) {
      return NextResponse.json({ error: 'Sales person name is required.' }, { status: 400 });
    }

    const salesPerson = createSalesPerson(resolved.id, name);
    return NextResponse.json({ success: true, salesPerson });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
