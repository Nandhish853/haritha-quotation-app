import { createQuotation, getNextQuotationNumber, getSettings } from '../src/lib/db';
import { generateQuotationPdf, generateQuotationHtml } from '../src/lib/pdf/pdfGenerator';
import { Quotation, QuotationItem } from '../src/lib/types';
import fs from 'fs';
import path from 'path';

async function generateTestQuotation() {
  console.log('=== GENERATING USER REQUIRED TEST QUOTATION (murthy / Whitefield / BEL554MH2I) ===\n');

  const settings = await getSettings();
  const quotationNumber = await getNextQuotationNumber();

  const item: QuotationItem = {
    id: `item-murthy-${Date.now()}`,
    slNo: 1,
    brand: 'BOSCH',
    category: 'MICROWAVE',
    model: 'BEL554MH2I',
    productName: 'Series 6 Built-in Microwave Oven with grill 25 l Stainless steel',
    imageUrl: 'https://media3.bsh-group.com/Product_Shots/15982845_BEL554MH2I_STP_def.webp',
    specifications: [
      'Built-in Microwave with Grill',
      '25 Litres Capacity',
      '8 Auto Programmes',
      'Stainless steel cavity',
    ],
    qty: 1,
    mrp: 179990,
    discountType: 'PERCENTAGE',
    discountValue: 11.11,
    discountAmount: 19998,
    bestPrice: 159992,
    totalPrice: 159992,
    isManualOverride: true,
  };

  const quotation: Quotation = {
    id: `quote-murthy-${Date.now()}`,
    quotationNumber,
    date: '23/08/2026',
    store: 'Whitefield',
    customer: {
      name: 'murthy',
      phone: '+91 98480 12345',
      email: 'murthy@example.com',
      address: 'Whitefield, Bangalore',
      date: '23/08/2026',
      store: 'Whitefield',
    },
    items: [item],
    totalQty: 1,
    totalMrp: 179990,
    totalDiscount: 19998,
    grandTotal: 159992,
    notes: settings.defaultNotes,
    bankDetails: {
      bankName: settings.bankName,
      accountName: settings.accountName,
      accountNumber: settings.accountNumber,
      ifscCode: settings.ifscCode,
      swiftCode: settings.swiftCode,
      branch: settings.branch,
      upiId: settings.upiId,
    },
    companyInfo: {
      companyName: 'HARITHA ENTERPRISES',
      tagline: '',
      address: '',
      phone: '',
      email: '',
      gstNumber: '',
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'GENERATED',
  };

  // Save to DB
  await createQuotation(quotation);
  console.log(`✓ Created quotation record ${quotation.quotationNumber} in database.`);

  // Generate HTML
  const html = await generateQuotationHtml(quotation);
  const htmlPath = path.join(__dirname, '..', 'test_murthy_quotation.html');
  fs.writeFileSync(htmlPath, html);
  console.log(`✓ Generated HTML preview file: ${htmlPath}`);

  // Generate PDF
  const pdfBuffer = await generateQuotationPdf(quotation);
  const pdfPath = path.join(__dirname, '..', 'test_murthy_quotation.pdf');
  fs.writeFileSync(pdfPath, pdfBuffer);
  console.log(`✓ Generated PDF file: ${pdfPath} (${pdfBuffer.length} bytes)`);

  console.log('\n=== TEST QUOTATION GENERATION COMPLETE ===');
}

generateTestQuotation().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
