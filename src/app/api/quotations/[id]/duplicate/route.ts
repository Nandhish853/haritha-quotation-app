import { NextRequest, NextResponse } from 'next/server';
import { duplicateQuotation, getQuotationById } from '@/lib/db';
import { canAccessQuotation, requireAuth } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;

    const existing = await getQuotationById(params.id);
    if (!existing) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }
    if (!canAccessQuotation(auth.user, existing)) {
      return NextResponse.json(
        { error: 'Forbidden: You cannot duplicate quotations from another store.' },
        { status: 403 }
      );
    }

    const saved = await duplicateQuotation(params.id);
    if (!saved) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, quotation: saved });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
