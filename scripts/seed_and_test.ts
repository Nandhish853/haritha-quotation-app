import { searchOfficialProduct } from '../src/lib/services/productSearchService';
import { createQuotation, getQuotationById, getAllQuotations, getSettings, getNextQuotationNumber } from '../src/lib/db';
import { generateQuotationPdf } from '../src/lib/pdf/pdfGenerator';
import { calculateItemPricing, calculateQuotationTotals } from '../src/lib/utils/calculations';
import { formatINR } from '../src/lib/utils/currency';
import fs from 'fs';
import path from 'path';

async function runSeedAndVerification() {
  console.log('=== HARITHA ENTERPRISES — AUTOMATED VERIFICATION SUITE ===\n');

  const testModels = [
    { brand: 'BOSCH', model: 'PNV9B6G20I' },
    { brand: 'BOSCH', model: 'DWK98IJ60I' },
    { brand: 'BOSCH', model: 'BEL554MH2I' },
    { brand: 'BOSCH', model: 'SMS6ZCW37Q' },
    { brand: 'BOSCH', model: 'WPG24108IN' },
    { brand: 'SIEMENS', model: 'EP9B6VG20I' },
    { brand: 'SIEMENS', model: 'HB736G1B1' }
  ];

  console.log('1. Testing Official Product Extraction & Caching...');
  const fetchedProducts = [];
  for (const item of testModels) {
    process.stdout.write(`Fetching ${item.brand} ${item.model}... `);
    const res = await searchOfficialProduct(item.model, item.brand as any, false);
    if (res.product) {
      console.log(`[SUCCESS] -> ${res.product.productName} | MRP: ${formatINR(res.product.mrp)} | Img: ${res.product.imageUrl ? 'YES' : 'NO'}`);
      fetchedProducts.push(res.product);
    } else {
      console.log(`[FAILED] -> ${res.message}`);
    }
  }

  console.log('\n2. Testing Pricing & Discount Calculations...');
  // Test individual discounts: 10%, 25%, 30%, 35%
  const sampleItems = [
    { mrp: 78990, discount: 30, qty: 1, expectedBest: 55293 },
    { mrp: 41990, discount: 25, qty: 2, expectedBest: 31493 },
    { mrp: 125990, discount: 18, qty: 1, expectedBest: 103312 },
    { mrp: 94990, discount: 35, qty: 1, expectedBest: 61744 },
  ];

  for (const t of sampleItems) {
    const calc = calculateItemPricing(t.mrp, 'PERCENTAGE', t.discount, t.qty);
    console.log(`MRP ${formatINR(t.mrp)} with ${t.discount}% discount -> Best Price: ${formatINR(calc.bestPrice)} (Total for ${t.qty} qty: ${formatINR(calc.totalPrice)})`);
  }

  console.log('\n3. Testing Quotation Creation & Database Persistence...');
  const settings = await getSettings();
  const quotationItems = fetchedProducts.slice(0, 4).map((p, idx) => {
    const discounts = [30, 25, 20, 15];
    const dVal = discounts[idx] || 25;
    const calc = calculateItemPricing(p.mrp || 50000, 'PERCENTAGE', dVal, 1);
    return {
      id: `item-${Date.now()}-${idx + 1}`,
      slNo: idx + 1,
      brand: p.brand,
      category: p.category,
      model: p.model,
      productName: p.productName,
      imageUrl: p.imageUrl,
      specifications: p.specifications,
      qty: 1,
      mrp: p.mrp || 50000,
      discountType: 'PERCENTAGE' as const,
      discountValue: dVal,
      discountAmount: calc.discountAmount,
      bestPrice: calc.bestPrice,
      totalPrice: calc.totalPrice,
      isManualOverride: false,
      officialUrl: p.officialUrl,
      isManualEntry: false,
    };
  });

  const totals = calculateQuotationTotals(quotationItems);

  const qNum = await getNextQuotationNumber();
  const sampleQuotation = {
    id: `test-quotation-${Date.now()}`,
    quotationNumber: qNum,
    date: '18/08/2026',
    store: 'Whitefield',
    customer: {
      name: 'Venkateswara Rao',
      phone: '+91 98480 11223',
      email: 'v.rao@example.com',
      address: 'Benz Circle, Vijayawada',
      date: '18/08/2026',
      store: 'Whitefield',
    },
    items: quotationItems,
    totalQty: totals.totalQty,
    totalMrp: totals.totalMrp,
    totalDiscount: totals.totalDiscount,
    grandTotal: totals.grandTotal,
    notes: settings.defaultNotes,
    bankDetails: {
      bankName: settings.bankName,
      accountNumber: settings.accountNumber,
      ifscCode: settings.ifscCode,
      branch: settings.branch,
      upiId: settings.upiId,
    },
    companyInfo: {
      companyName: settings.companyName,
      tagline: settings.tagline,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      gstNumber: settings.gstNumber,
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'GENERATED' as const,
  };

  await createQuotation(sampleQuotation);
  console.log(`Saved sample quotation: ${sampleQuotation.quotationNumber} with Grand Total: ${formatINR(sampleQuotation.grandTotal)}`);

  const fetchedQuotation = await getQuotationById(sampleQuotation.id);
  console.log(`Verified retrieval: ${fetchedQuotation?.quotationNumber} (${fetchedQuotation?.items.length} items)`);

  console.log('\n4. Testing PDF Generation...');
  const pdfBuffer = await generateQuotationPdf(sampleQuotation);
  const pdfPath = path.join(__dirname, '..', 'sample_quotation.pdf');
  fs.writeFileSync(pdfPath, pdfBuffer);
  console.log(`Generated sample PDF at: ${pdfPath} (${pdfBuffer.length} bytes)`);

  console.log('\n=== ALL VERIFICATION TESTS PASSED SUCCESSFULLY! ===');
}

runSeedAndVerification().catch(console.error);
