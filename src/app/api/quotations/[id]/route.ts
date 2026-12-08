import { NextRequest, NextResponse } from 'next/server';
import {
  assignQuotationStore,
  deleteQuotation,
  getQuotationById,
  updateQuotationStatus,
} from '@/lib/db';
import { QUOTATION_STATUS_OPTIONS, QuotationStatus, resolveCanonicalStore } from '@/lib/types';
import { canAccessQuotation, requireAuth } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;

    const quotation = getQuotationById(params.id);
    if (!quotation) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }
    if (!canAccessQuotation(auth.user, quotation)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to access another store’s quotation.' },
        { status: 403 }
      );
    }
    return NextResponse.json({ quotation });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;
    const { user } = auth;

    const existing = getQuotationById(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }
    if (!canAccessQuotation(user, existing)) {
      return NextResponse.json(
        { error: 'Forbidden: You cannot modify quotations belonging to another store.' },
        { status: 403 }
      );
    }

    const body = await req.json();

    // Prevent non-admin users from altering a quotation's store assignment
    if ((body?.store !== undefined || body?.storeId !== undefined || body?.assignStoreId !== undefined) && user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Forbidden: Only an administrator can modify quotation store assignment.' },
        { status: 403 }
      );
    }

    // Main Quotation History is strictly read-only for status
    if (body?.source === 'quotation-history') {
      return NextResponse.json(
        { error: 'Forbidden: Quotation status cannot be changed from main Quotation History. Use Sales History.' },
        { status: 403 }
      );
    }

    // Handle Admin store assignment for flagged review quotations
    if (user.role === 'ADMIN' && body?.assignStoreId) {
      const targetStore = resolveCanonicalStore(body.assignStoreId);
      if (!targetStore) {
        return NextResponse.json({ error: 'Invalid target store.' }, { status: 400 });
      }
      const reassigned = assignQuotationStore(params.id, targetStore.id);
      return NextResponse.json({ success: true, quotation: reassigned });
    }

    const status = typeof body?.status === 'string' ? body.status.trim() : '';

    if (!(QUOTATION_STATUS_OPTIONS as readonly string[]).includes(status)) {
      return NextResponse.json(
        { error: `Invalid status. Allowed values: ${QUOTATION_STATUS_OPTIONS.join(', ')}` },
        { status: 400 }
      );
    }

    const updated = updateQuotationStatus(params.id, status as QuotationStatus);
    if (!updated) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, quotation: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;

    const existing = getQuotationById(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }
    if (!canAccessQuotation(auth.user, existing)) {
      return NextResponse.json(
        { error: 'Forbidden: You cannot delete quotations belonging to another store.' },
        { status: 403 }
      );
    }

    const success = deleteQuotation(params.id);
    return NextResponse.json({ success });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
