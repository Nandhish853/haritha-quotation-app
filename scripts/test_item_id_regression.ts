import {
  createQuotation,
  getQuotationById,
  getAllQuotations,
  getNextQuotationNumber,
  getSettings,
  getDb,
} from '../src/lib/db';
import { calculateQuotationTotals } from '../src/lib/utils/calculations';
import { formatINR } from '../src/lib/utils/currency';
import { Quotation, QuotationItem } from '../src/lib/types';
import { randomUUID } from 'crypto';

async function runRegressionTests() {
  console.log('=== QUOTATION ITEM ID & 3-PRODUCT SAVE REGRESSION TESTS ===\n');

  const settings = await getSettings();
  const existingCountBefore = (await getAllQuotations()).length;
  console.log(`Existing quotations in history before test: ${existingCountBefore}`);

  // ------------------------------------------------------------------
  // 1. Exact 3-Product Scenario from User Screenshot (with colliding input IDs)
  // ------------------------------------------------------------------
  console.log('\n--- TEST 1: Exact 3-Product Scenario (DWK98JL60T, SMS6ZCW37Q, CTC39S22VI) ---');
  const items3: QuotationItem[] = [
    {
      id: 'colliding-id',
      slNo: 1,
      brand: 'BOSCH',
      category: 'HOOD',
      model: 'DWK98JL60T',
      productName: 'BOSCH HOOD DWK98JL60T',
      imageUrl: '',
      specifications: ['Wall-Mounted Hood'],
      qty: 1,
      mrp: 41990,
      discountType: 'PERCENTAGE',
      discountValue: 25,
      discountAmount: 10498,
      bestPrice: 31492,
      totalPrice: 31492,
      isManualOverride: true,
    },
    {
      id: 'colliding-id', // Intentionally identical client ID to verify server/DB protection
      slNo: 2,
      brand: 'BOSCH',
      category: 'DISHWASHER',
      model: 'SMS6ZCW37Q',
      productName: 'BOSCH DISHWASHER SMS6ZCW37Q',
      imageUrl: '',
      specifications: ['Free-standing Dishwasher'],
      qty: 1,
      mrp: 125990,
      discountType: 'PERCENTAGE',
      discountValue: 25,
      discountAmount: 31498,
      bestPrice: 94492,
      totalPrice: 94492,
      isManualOverride: true,
    },
    {
      id: 'colliding-id', // Intentionally identical client ID
      slNo: 3,
      brand: 'BOSCH',
      category: 'REFRIGERATOR',
      model: 'CTC39S22VI',
      productName: 'BOSCH REFRIGERATOR CTC39S22VI',
      imageUrl: '',
      specifications: ['Refrigerator'],
      qty: 1,
      mrp: 71390,
      discountType: 'PERCENTAGE',
      discountValue: 25,
      discountAmount: 17848,
      bestPrice: 53542,
      totalPrice: 53542,
      isManualOverride: true,
    },
  ];

  const totals = calculateQuotationTotals(items3);
  console.log(`Calculated Total MRP: ${formatINR(totals.totalMrp)} | Grand Total: ${formatINR(totals.grandTotal)}`);
  if (totals.totalMrp !== 239370) {
    throw new Error(`Expected Total MRP 239370, got ${totals.totalMrp}`);
  }
  if (totals.grandTotal !== 179526) {
    throw new Error(`Expected Grand Total 179526, got ${totals.grandTotal}`);
  }

  const q1: Quotation = {
    id: randomUUID(),
    quotationNumber: await getNextQuotationNumber(),
    date: '07/12/2026',
    store: 'Whitefield',
    salesPersonName: 'Nandish',
    quotationCreatedBy: 'Staff',
    referenceArchitectName: '',
    nextFollowUpDate: '',
    customer: {
      name: 'Regression Test Customer',
      phone: '9848012345',
      email: '',
      address: 'Whitefield',
      date: '07/12/2026',
      store: 'Whitefield',
      salesPersonName: 'Nandish',
      quotationCreatedBy: 'Staff',
    },
    items: items3,
    totalQty: totals.totalQty,
    totalMrp: totals.totalMrp,
    totalDiscount: totals.totalDiscount,
    grandTotal: totals.grandTotal,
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
      companyName: settings.companyName,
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

  await createQuotation(q1);
  const fetched1 = await getQuotationById(q1.id);
  if (!fetched1 || fetched1.items.length !== 3) {
    throw new Error(`Expected 3 saved items, got ${fetched1?.items.length}`);
  }
  const ids1 = fetched1.items.map((it) => it.id);
  const uniqueIds1 = new Set(ids1);
  if (uniqueIds1.size !== 3) {
    throw new Error(`Expected 3 unique item IDs, got ${JSON.stringify(ids1)}`);
  }
  console.log(`✓ Saved 3-product quotation ${fetched1.quotationNumber} with unique item IDs: ${ids1.join(', ')}`);

  // ------------------------------------------------------------------
  // 2. Second quotation with the same items & same colliding IDs -> No conflict
  // ------------------------------------------------------------------
  console.log('\n--- TEST 2: Second Quotation With Same Products & Colliding Client IDs ---');
  const q2: Quotation = {
    ...q1,
    id: randomUUID(),
    quotationNumber: await getNextQuotationNumber(),
    items: items3.map((it) => ({ ...it, id: ids1[0] })), // Reuse exact existing DB item ID!
  };
  await createQuotation(q2);
  const fetched2 = await getQuotationById(q2.id);
  if (!fetched2 || fetched2.items.length !== 3) {
    throw new Error('Failed to save second quotation without ID conflict');
  }
  const ids2 = fetched2.items.map((it) => it.id);
  if (new Set([...ids1, ...ids2]).size !== 6) {
    throw new Error('Item IDs collided across quotations!');
  }
  console.log(`✓ Saved second quotation ${fetched2.quotationNumber} with 3 brand-new unique item IDs.`);

  // ------------------------------------------------------------------
  // 3. Same product twice in one quotation
  // ------------------------------------------------------------------
  console.log('\n--- TEST 3: Same Product Added Twice in One Quotation ---');
  const dupItems: QuotationItem[] = [
    { ...items3[1], slNo: 1, id: 'dup-model-id' },
    { ...items3[1], slNo: 2, id: 'dup-model-id' },
  ];
  const dupTotals = calculateQuotationTotals(dupItems);
  const q3: Quotation = {
    ...q1,
    id: randomUUID(),
    quotationNumber: await getNextQuotationNumber(),
    items: dupItems,
    totalQty: dupTotals.totalQty,
    totalMrp: dupTotals.totalMrp,
    totalDiscount: dupTotals.totalDiscount,
    grandTotal: dupTotals.grandTotal,
  };
  await createQuotation(q3);
  const fetched3 = await getQuotationById(q3.id);
  if (!fetched3 || fetched3.items.length !== 2 || new Set(fetched3.items.map((i) => i.id)).size !== 2) {
    throw new Error('Same product twice failed to save with distinct item IDs');
  }
  console.log(`✓ Same product twice saved in ${fetched3.quotationNumber} with distinct item IDs.`);

  // ------------------------------------------------------------------
  // 4. Verify existing quotation history preserved
  // ------------------------------------------------------------------
  const existingCountAfter = (await getAllQuotations()).length;
  if (existingCountAfter !== existingCountBefore + 3) {
    throw new Error(`Expected ${existingCountBefore + 3} quotations in history, got ${existingCountAfter}`);
  }
  const db = getDb();
  const totalRows = (db.prepare('SELECT COUNT(*) as c FROM quotation_items').get() as any).c;
  const distinctIdRows = (db.prepare('SELECT COUNT(DISTINCT id) as c FROM quotation_items').get() as any).c;
  if (totalRows !== distinctIdRows) {
    throw new Error(`Database integrity check failed: ${totalRows} rows vs ${distinctIdRows} distinct IDs`);
  }
  console.log(`✓ History preserved (${existingCountAfter} quotations), DB integrity verified (${totalRows} items, all unique).\n`);

  console.log('=== ALL REGRESSION TESTS PASSED 100%! ===');
}

runRegressionTests().catch((err) => {
  console.error('Regression test failure:', err);
  process.exit(1);
});
