import { searchOfficialProduct } from '../src/lib/services/productSearchService';
import { calculateFromDiscount, calculateFromBestPrice, calculateQuotationTotals } from '../src/lib/utils/calculations';
import { generateQuotationHtml, generateQuotationPdf } from '../src/lib/pdf/pdfGenerator';
import { createQuotation, getNextQuotationNumber, getSettings } from '../src/lib/db';
import { formatINR } from '../src/lib/utils/currency';
import { Quotation, QuotationItem } from '../src/lib/types';
import fs from 'fs';
import path from 'path';

async function runValidationTests() {
  console.log('=== HARITHA ENTERPRISES — PRICING & HEADER VALIDATION SUITE ===\n');

  // -------------------------------------------------------------
  // TEST 1: Fetched MRP = ₹78,990 -> Change MRP to ₹75,000
  // -------------------------------------------------------------
  console.log('--- TEST 1: Change MRP from ₹78,990 to ₹75,000 ---');
  const initialMrp = 78990;
  const editedMrp = 75000;
  const discountPct = 30;

  const calc1 = calculateFromDiscount(editedMrp, discountPct, 1);
  console.log(`Edited MRP: ${formatINR(editedMrp)} with ${discountPct}% discount`);
  console.log(`Calculated Best Price: ${formatINR(calc1.bestPrice)} (Discount: ${formatINR(calc1.discountAmount)})`);
  if (calc1.bestPrice !== 52500) {
    throw new Error(`TEST 1 Failed: Expected 52500, got ${calc1.bestPrice}`);
  }
  console.log('TEST 1: PASSED ✓\n');

  // -------------------------------------------------------------
  // TEST 2: Change Best Price to ₹50,000 directly
  // -------------------------------------------------------------
  console.log('--- TEST 2: Direct Best Price Change to ₹50,000 ---');
  const customBestPrice = 50000;
  const calc2 = calculateFromBestPrice(editedMrp, customBestPrice, 1);
  console.log(`MRP: ${formatINR(editedMrp)}, Manually Entered Best Price: ${formatINR(customBestPrice)}`);
  console.log(`Recalculated Discount: ${calc2.discountPercent}% (${formatINR(calc2.discountAmount)})`);
  if (calc2.bestPrice !== 50000 || calc2.discountAmount !== 25000) {
    throw new Error(`TEST 2 Failed: Expected Best Price 50000 and Discount 25000, got ${calc2.bestPrice}, ${calc2.discountAmount}`);
  }
  console.log('TEST 2: PASSED ✓\n');

  // -------------------------------------------------------------
  // TEST 3: Change quantity to 2 with Best Price ₹50,000
  // -------------------------------------------------------------
  console.log('--- TEST 3: Quantity = 2 with Best Price ₹50,000 ---');
  const qty3 = 2;
  const calc3 = calculateFromBestPrice(editedMrp, customBestPrice, qty3);
  console.log(`Best Price ${formatINR(customBestPrice)} × ${qty3} units = Total: ${formatINR(calc3.totalPrice)}`);
  if (calc3.totalPrice !== 100000) {
    throw new Error(`TEST 3 Failed: Expected Total 100000, got ${calc3.totalPrice}`);
  }
  console.log('TEST 3: PASSED ✓\n');

  // -------------------------------------------------------------
  // TEST 4: Two Different Products with Custom Best Prices
  // (Product 1: MRP ₹78,990, Best Price ₹52,000, Qty 1 -> Total ₹52,000)
  // (Product 2: MRP ₹41,990, Best Price ₹28,000, Qty 2 -> Total ₹56,000)
  // (Grand Total: ₹1,08,000)
  // -------------------------------------------------------------
  console.log('--- TEST 4: Multi-Product Independent Pricing & Grand Total ---');
  const item1: QuotationItem = {
    id: `val-p1-${Date.now()}`,
    slNo: 1,
    brand: 'BOSCH',
    category: 'HOB',
    model: 'PNV9B6G20I',
    productName: 'Series 6 Gas hob 90 cm Tempered glass, Black',
    imageUrl: 'https://media3.bsh-group.com/Product_Shots/14352125_PNV9B6G20I_STP_def.webp',
    specifications: ['90 cm Tempered Glass', '5 Burners'],
    qty: 1,
    mrp: 78990,
    discountType: 'PERCENTAGE',
    discountValue: 34.17,
    discountAmount: 26990,
    bestPrice: 52000,
    totalPrice: 52000,
    isManualOverride: true,
  };

  const item2: QuotationItem = {
    id: `val-p2-${Date.now()}`,
    slNo: 2,
    brand: 'BOSCH',
    category: 'HOOD',
    model: 'DWK98IJ60I',
    productName: 'Series 4 Wall-Mounted Cooker Hood 90 cm Black',
    imageUrl: 'https://media3.bsh-group.com/Product_Shots/17592965_DWK98IJ60I_STP_def.webp',
    specifications: ['90 cm Wall-Mounted', 'Touch Control'],
    qty: 2,
    mrp: 41990,
    discountType: 'PERCENTAGE',
    discountValue: 33.32,
    discountAmount: 13990,
    bestPrice: 28000,
    totalPrice: 56000,
    isManualOverride: true,
  };

  const itemsList = [item1, item2];
  const totals4 = calculateQuotationTotals(itemsList);
  console.log(`Product 1 Total: ${formatINR(item1.totalPrice)}`);
  console.log(`Product 2 Total: ${formatINR(item2.totalPrice)}`);
  console.log(`Calculated Grand Total: ${formatINR(totals4.grandTotal)} (Total Qty: ${totals4.totalQty})`);

  if (totals4.grandTotal !== 108000 || totals4.totalQty !== 3) {
    throw new Error(`TEST 4 Failed: Expected Grand Total 108000, got ${totals4.grandTotal}`);
  }
  console.log('TEST 4: PASSED ✓\n');

  // -------------------------------------------------------------
  // TEST 5: PDF Verification (Header, Brands, Overrides, Grand Total)
  // -------------------------------------------------------------
  console.log('--- TEST 5: PDF HTML & Binary Generation Verification ---');
  const settings = await getSettings();
  const sampleQuotation: Quotation = {
    id: `val-quote-${Date.now()}`,
    quotationNumber: await getNextQuotationNumber(),
    date: '20/08/2026',
    store: 'Whitefield',
    customer: {
      name: 'Ramesh Naidu',
      phone: '+91 98480 99887',
      email: 'ramesh@example.com',
      address: 'Whitefield, Bangalore',
      date: '20/08/2026',
      store: 'Whitefield',
    },
    items: itemsList,
    totalQty: totals4.totalQty,
    totalMrp: totals4.totalMrp,
    totalDiscount: totals4.totalDiscount,
    grandTotal: totals4.grandTotal,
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

  await createQuotation(sampleQuotation);

  // Generate HTML and check content
  const html = await generateQuotationHtml(sampleQuotation);

  // 1. Verify "HARITHA ENTERPRISES" is present
  if (!html.includes('HARITHA ENTERPRISES')) {
    throw new Error('TEST 5 Failed: HARITHA ENTERPRISES missing in HTML');
  }

  // 2. Verify "BOSCH | SIEMENS HOME APPLIANCES" is NOT in the company header
  if (html.includes('class="tagline"') || html.includes('SIEMENS HOME APPLIANCES')) {
    throw new Error('TEST 5 Failed: Brand tagline still present in header HTML');
  }

  // 3. Verify Bosch is in Brand column
  if (!html.includes('BOSCH</span>')) {
    throw new Error('TEST 5 Failed: BOSCH brand badge missing from table');
  }

  // 4. Verify Final Edited Prices in HTML
  if (!html.includes('₹78,990') || !html.includes('₹52,000') || !html.includes('₹41,990') || !html.includes('₹28,000')) {
    throw new Error('TEST 5 Failed: Final edited MRP / Best Prices missing in HTML');
  }

  // 5. Verify Grand Total in HTML
  if (!html.includes('₹1,08,000')) {
    throw new Error('TEST 5 Failed: Grand Total ₹1,08,000 missing in HTML');
  }

  // 6. Generate PDF Buffer
  const pdfBuffer = await generateQuotationPdf(sampleQuotation);
  const outPath = path.join(__dirname, '..', 'validation_sample_quotation.pdf');
  fs.writeFileSync(outPath, pdfBuffer);
  console.log(`Generated validation PDF: ${outPath} (${pdfBuffer.length} bytes)`);

  console.log('TEST 5: PASSED ✓\n');

  console.log('=== ALL 5 VALIDATION TESTS PASSED WITH 100% SUCCESS! ===');
}

runValidationTests().catch((err) => {
  console.error('Validation test error:', err);
  process.exit(1);
});
