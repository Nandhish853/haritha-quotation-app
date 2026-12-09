import { NextRequest, NextResponse } from 'next/server';
import { createSalesPerson, getSalesPersonsByStore, recordAuditLog, resolveStoreInput } from '@/lib/db';
import { canAccessStore, getAuthorizedStoreIds, requireAdmin, requireAuth } from '@/lib/auth/serverAuth';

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
        const resolved = await resolveStoreInput(requestedStoreRaw);
        if (!resolved || resolved.id !== user.storeId) {
          return NextResponse.json(
            { error: 'Forbidden: Cannot access sales persons assigned to another store.' },
            { status: 403 }
          );
        }
      }
      const salesPersons = await getSalesPersonsByStore(user.storeId);
      return NextResponse.json({ salesPersons, storeId: user.storeId });
    }

    // ADMIN or SUPER_ADMIN role
    const authorizedStoreIds = getAuthorizedStoreIds(user);
    let targetStoreId = undefined;
    if (requestedStoreRaw && requestedStoreRaw.trim()) {
      const resolved = await resolveStoreInput(requestedStoreRaw);
      if (!resolved) {
        return NextResponse.json({ error: 'Invalid store filter.' }, { status: 400 });
      }
      if (!canAccessStore(user, resolved.id)) {
        return NextResponse.json(
          { error: 'Forbidden: You are not assigned to this store.' },
          { status: 403 }
        );
      }
      targetStoreId = resolved.id;
    }

    let salesPersons = await getSalesPersonsByStore(targetStoreId);
    if (!targetStoreId && authorizedStoreIds !== null) {
      const allowedSet = new Set(authorizedStoreIds);
      salesPersons = salesPersons.filter((sp) => allowedSet.has(sp.storeId));
    }
    return NextResponse.json({ salesPersons, storeId: targetStoreId || null });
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
      !auth.user.permissions.includes('MANAGE_SALES_PERSONS')
    ) {
      return NextResponse.json(
        { error: 'Forbidden: Your admin account does not have permission to manage sales persons.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const storeRaw = body?.storeId || body?.store;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';

    const resolved = await resolveStoreInput(storeRaw);
    if (!resolved) {
      return NextResponse.json({ error: 'Valid store is required.' }, { status: 400 });
    }
    if (!canAccessStore(auth.user, resolved.id)) {
      return NextResponse.json(
        { error: 'Forbidden: You cannot add sales persons to an unassigned store.' },
        { status: 403 }
      );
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
    return NextResponse.json({ success: true, salesPerson });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
