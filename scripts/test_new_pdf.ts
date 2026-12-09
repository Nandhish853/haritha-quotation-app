import { getQuotationById, getAllQuotations } from '../src/lib/db';
import { generateQuotationPdf } from '../src/lib/pdf/pdfGenerator';
import fs from 'fs';
import path from 'path';

async function testPdf() {
  const quotations = await getAllQuotations();
  if (quotations.length === 0) {
    console.log('No quotations found');
    return;
  }

  const q = quotations[0];
  console.log(`Generating PDF for ${q.quotationNumber} (${q.customer.name})...`);
  const buf = await generateQuotationPdf(q);
  const outPath = path.join(__dirname, '..', 'updated_sample_quotation.pdf');
  fs.writeFileSync(outPath, buf);
  console.log(`Saved updated PDF to ${outPath} (${buf.length} bytes)`);
}

testPdf().catch(console.error);
