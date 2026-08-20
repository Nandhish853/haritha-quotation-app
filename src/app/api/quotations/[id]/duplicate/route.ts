import { NextRequest, NextResponse } from 'next/server';
import { createQuotation, getNextQuotationNumber, getQuotationById } from '@/lib/db';
import { Quotation } from '@/lib/types';
import { randomUUID } from 'crypto';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const existing = getQuotationById(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }

    const newQuotationNumber = getNextQuotationNumber();
    const newId = randomUUID();

    const duplicated: Quotation = {
      ...existing,
      id: newId,
      quotationNumber: newQuotationNumber,
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      items: existing.items.map((it) => ({
        ...it,
        id: randomUUID(),
      })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'GENERATED',
    };

    const saved = createQuotation(duplicated);
    return NextResponse.json({ success: true, quotation: saved });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
