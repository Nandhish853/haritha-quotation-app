import { getQuotationById } from '../src/lib/db';
import { generateQuotationPdf } from '../src/lib/pdf/pdfGenerator';
import fs from 'fs';
import path from 'path';

async function testFallback() {
  const quote = (await getQuotationById('quote-murthy-1787509490000')) || {
    id: 'quote-test-fallback',
    quotationNumber: 'HE-2026-0002',
    date: '23/08/2026',
    store: 'Whitefield',
    customer: {
      name: 'nandhish',
      phone: '+91 98480 12345',
      email: 'nandhish@example.com',
      address: 'Whitefield, Bangalore',
      date: '23/08/2026',
      store: 'Whitefield',
    },
    items: [
      {
        id: 'item-1',
        slNo: 1,
        brand: 'BOSCH',
        category: 'MICROWAVE',
        model: 'BEL554MH2I',
        productName: 'Series 6 Built-in Microwave with grill Dark grey metallic',
        imageUrl: 'https://media3.bsh-group.com/Product_Shots/15982845_BEL554MH2I_STP_def.webp',
        specifications: [
          'Main colour of product: Dark grey metallic',
          'Door colour: Brushed black steel anti-fingerprint',
          'User interface: White LED, touch control',
        ],
        qty: 1,
        mrp: 179990,
        discountType: 'PERCENTAGE',
        discountValue: 11.11,
        discountAmount: 19998,
        bestPrice: 159992,
        totalPrice: 159992,
        isManualOverride: true,
      },
    ],
    totalQty: 1,
    totalMrp: 179990,
    totalDiscount: 19998,
    grandTotal: 159992,
    notes: 'Standard terms',
    bankDetails: {
      accountName: 'HARITHA ENTERPRISES',
      accountNumber: '10240352737',
      ifscCode: 'IDFB0080153',
      swiftCode: 'IDFBINBBMUM',
      bankName: 'IDFC FIRST',
      branch: 'Whitefield Branch',
      upiId: '',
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

  // We test the pdf generation directly
  const pdfBuffer = await generateQuotationPdf(quote as any);
  const outPath = path.join(__dirname, '..', 'test_serverless_simulated_pdf.pdf');
  fs.writeFileSync(outPath, pdfBuffer);
  console.log(`Generated simulated serverless PDF: ${outPath} (${pdfBuffer.length} bytes)`);
}

testFallback().catch(console.error);
