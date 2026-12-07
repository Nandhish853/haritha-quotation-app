import { NextRequest, NextResponse } from 'next/server';
import { getQuotationById } from '@/lib/db';
import { generateQuotationPdf } from '@/lib/pdf/pdfGenerator';
import { buildQuotationPdfFilename } from '@/lib/utils/filename';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const quotation = getQuotationById(params.id);
    if (!quotation) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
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
