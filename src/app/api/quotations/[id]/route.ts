import { NextRequest, NextResponse } from 'next/server';
import { deleteQuotation, getQuotationById, updateQuotationStatus } from '@/lib/db';
import { QUOTATION_STATUS_OPTIONS, QuotationStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const quotation = getQuotationById(params.id);
    if (!quotation) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }
    return NextResponse.json({ quotation });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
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
    const success = deleteQuotation(params.id);
    return NextResponse.json({ success });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
