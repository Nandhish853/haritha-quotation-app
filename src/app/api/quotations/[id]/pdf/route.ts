import { NextRequest, NextResponse } from 'next/server';
import { getQuotationById } from '@/lib/db';
import { generateQuotationPdf } from '@/lib/pdf/pdfGenerator';
import { buildQuotationPdfFilename } from '@/lib/utils/filename';
import { canAccessQuotation, requireAuth } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;

    const quotation = await getQuotationById(params.id);
    if (!quotation) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }
    if (!canAccessQuotation(auth.user, quotation)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to download another store’s quotation PDF.' },
        { status: 403 }
      );
    }

    const pdfBuffer = await generateQuotationPdf(quotation);
    const filename = buildQuotationPdfFilename(quotation);

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    });
  } catch (error: any) {
    console.error('Error generating quotation PDF:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
