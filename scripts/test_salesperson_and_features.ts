import {
  createQuotation,
  getQuotationById,
  getAllQuotations,
  getNextQuotationNumber,
  incrementQuotationSequence,
  updateQuotationStatus,
  hasMultipleQuotationsForCustomer,
  getSettings,
  getDb,
} from '../src/lib/db';
import { generateQuotationHtml, generateQuotationPdf, generateJsPdfFallback } from '../src/lib/pdf/pdfGenerator';
import { buildQuotationPdfFilename, formatFollowUpDate } from '../src/lib/utils/filename';
import { calculateFromDiscount, calculateFromBestPrice } from '../src/lib/utils/calculations';
import { searchOfficialProduct } from '../src/lib/services/productSearchService';
import { QUOTATION_STATUS_OPTIONS, Quotation, QuotationItem } from '../src/lib/types';
import fs from 'fs';
import path from 'path';

function makeItem(overrides: Partial<QuotationItem> = {}): QuotationItem {
  return {
    id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    slNo: 1,
    brand: 'BOSCH',
    category: 'MICROWAVE',
    model: 'BEL554MH2I',
    productName: 'Series 6 Built-in Microwave Oven with grill 25 l',
    imageUrl: 'https://media3.bsh-group.com/Product_Shots/25607446_BEL554MH2I_STP_def.webp',
    specifications: ['Built-in Microwave with Grill', '25 Litres Capacity'],
    qty: 1,
    mrp: 79990,
    discountType: 'PERCENTAGE',
    discountValue: 15,
    discountAmount: 11999,
    bestPrice: 67991,
    totalPrice: 67991,
    isManualOverride: true,
    ...overrides,
  };
}

async function runTests() {
  console.log('=== HARITHA ENTERPRISES — NEW FEATURES VERIFICATION SUITE ===\n');

  const settings = await getSettings();
  const ts = Date.now();

  // 1-5: Sales Person Name, Created By, Customer Name, Optional Architect & Follow-Up Date
  console.log('--- 1-5: Saving & Retrieving New Quotation Fields ---');
  const q1Num = await getNextQuotationNumber();
  const q1: Quotation = {
    id: `feat-q1-${ts}`,
    quotationNumber: q1Num,
    date: '07/12/2026',
    store: 'Whitefield',
    salesPersonName: 'Nandish',
    quotationCreatedBy: 'Kiran Staff',
    referenceArchitectName: 'Studio Design Lab',
    nextFollowUpDate: '2026-12-20',
    customer: {
      name: 'Murthy Rao',
      phone: '+91 98480 12345',
      email: 'murthy@example.com',
      address: 'Whitefield, Bangalore',
      date: '07/12/2026',
      store: 'Whitefield',
      salesPersonName: 'Nandish',
      quotationCreatedBy: 'Kiran Staff',
      referenceArchitectName: 'Studio Design Lab',
      nextFollowUpDate: '2026-12-20',
    },
    items: [
      makeItem(),
      makeItem({
        slNo: 2,
        brand: 'SIEMENS',
        category: 'HOB',
        model: 'EP9B6VG20I',
        productName: 'iQ500 Gas hob 90 cm Tempered glass, Black',
        imageUrl: 'https://media3.bsh-group.com/Product_Shots/21344097_EP9B6VG20I_STP_def.webp',
        mrp: 98990,
        bestPrice: 74242,
        totalPrice: 74242,
      }),
    ],
    totalQty: 2,
    totalMrp: 178980,
    totalDiscount: 36747,
    grandTotal: 142233,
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
  await createQuotation(q1);

  const fetchedQ1 = await getQuotationById(q1.id);
  if (!fetchedQ1) throw new Error('Failed to fetch saved quotation q1');
  if (fetchedQ1.salesPersonName !== 'Nandish') throw new Error('Sales Person Name mismatch');
  if (fetchedQ1.quotationCreatedBy !== 'Kiran Staff') throw new Error('Quotation Created By mismatch');
  if (fetchedQ1.customer.name !== 'Murthy Rao') throw new Error('Customer Name mismatch');
  if (fetchedQ1.referenceArchitectName !== 'Studio Design Lab') throw new Error('Reference Architect Name mismatch');
  if (fetchedQ1.nextFollowUpDate !== '2026-12-20') throw new Error('Next Follow-up Date mismatch');
  console.log('✓ Sales Person, Created By, Customer, Architect, Follow-up Date persisted accurately.\n');

  // Optional fields omitted check
  const q2Num = await getNextQuotationNumber();
  const q2: Quotation = {
    ...q1,
    id: `feat-q2-${ts}`,
    quotationNumber: q2Num,
    referenceArchitectName: '',
    nextFollowUpDate: '',
    customer: {
      ...q1.customer,
      referenceArchitectName: '',
      nextFollowUpDate: '',
    },
    items: [makeItem({ mrp: 179990, bestPrice: 159992, totalPrice: 159992 })],
    totalMrp: 179990,
    grandTotal: 159992,
  };
  await createQuotation(q2);

  // 6 & 7: Sales person separation & non-overwrite for same customer
  console.log('--- 6 & 7: Sales Person Separation & Non-Overwrite ---');
  const q3Num = await getNextQuotationNumber();
  const q3: Quotation = {
    ...q1,
    id: `feat-q3-${ts}`,
    quotationNumber: q3Num,
    salesPersonName: 'Ravi',
    quotationCreatedBy: 'Anitha Staff',
    customer: {
      ...q1.customer,
      salesPersonName: 'Ravi',
      quotationCreatedBy: 'Anitha Staff',
    },
    items: [makeItem()],
  };
  await createQuotation(q3);

  const nandishQuotes = await getAllQuotations(undefined, 'Nandish');
  const raviQuotes = await getAllQuotations(undefined, 'Ravi');
  const nandishMurthy = nandishQuotes.filter((q) => q.customer.name === 'Murthy Rao');
  if (nandishMurthy.length < 2) {
    throw new Error(`Expected >=2 quotations for Nandish -> Murthy Rao without overwrite, got ${nandishMurthy.length}`);
  }
  if (nandishQuotes.some((q) => q.id === q3.id)) {
    throw new Error('Ravi quotation leaked into Nandish filter');
  }
  if (!raviQuotes.some((q) => q.id === q3.id)) {
    throw new Error('Ravi quotation missing from Ravi filter');
  }
  console.log(`✓ Nandish has ${nandishMurthy.length} separate quotations for Murthy Rao; Ravi folder isolated.\n`);

  // 8: CustomerName_QuotationNumber_Date PDF Filename Format & Status Persistence
  console.log('--- 8: CustomerName_QuotationNumber_Date PDF Filename & Status Persistence ---');
  const uniqueCustName = `UniqueCust_${ts}`;
  const fnSingle = buildQuotationPdfFilename({
    quotationNumber: 'HE-2026-0001',
    createdAt: '2026-12-07T10:00:00.000Z',
    date: '07/12/2026',
    customer: { name: uniqueCustName } as any,
  });
  if (fnSingle !== `${uniqueCustName}_HE-2026-0001_2026-12-07.pdf`) {
    throw new Error(`Unexpected standardized filename: ${fnSingle}`);
  }
  const expectedDate = fetchedQ1.createdAt.slice(0, 10);
  const fnMulti = buildQuotationPdfFilename(fetchedQ1);
  if (fnMulti !== `Murthy_Rao_${q1Num}_${expectedDate}.pdf`) {
    throw new Error(`Unexpected multi-quotation customer filename: ${fnMulti}`);
  }
  const fnDirty = buildQuotationPdfFilename({
    quotationNumber: 'HE-2026-0099',
    createdAt: '2026-12-08T00:00:00.000Z',
    date: '08/12/2026',
    customer: { name: 'Murthy: & Co*' } as any,
  });
  if (/[\\/:*?"<>|]/.test(fnDirty) || !fnDirty.startsWith('Murthy') || !fnDirty.includes('HE-2026-0099_2026-12-08.pdf')) {
    throw new Error(`Filename sanitization failed: ${fnDirty}`);
  }
  console.log(`✓ Filenames verified: ${fnSingle} | Multi: ${fnMulti} | Sanitized: ${fnDirty}`);

  if (fetchedQ1.status !== 'New Quotation Shared') {
    throw new Error(`Expected default status 'New Quotation Shared', got ${fetchedQ1.status}`);
  }
  const countBeforeStatusUpdate = (await getAllQuotations()).length;
  for (const st of QUOTATION_STATUS_OPTIONS) {
    const updated = await updateQuotationStatus(fetchedQ1.id, st);
    if (!updated || updated.status !== st) {
      throw new Error(`Status update failed for ${st}`);
    }
    const reFetched = await getQuotationById(fetchedQ1.id);
    if (!reFetched || reFetched.status !== st || reFetched.grandTotal !== fetchedQ1.grandTotal || reFetched.items.length !== fetchedQ1.items.length) {
      throw new Error(`Status persistence or data integrity check failed for ${st}`);
    }
  }
  if ((await getAllQuotations()).length !== countBeforeStatusUpdate) {
    throw new Error('Updating status must not create a new quotation');
  }
  console.log('✓ All 5 quotation status options persisted cleanly without duplicating or altering quotation data.\n');

  // 9 & 12: PDF Image Quality, Layout & Information Order
  console.log('--- 9 & 12: PDF HTML Order, Optional Omission & High-Res PDF Generation ---');
  const htmlWithOpts = await generateQuotationHtml(fetchedQ1);
  const orderedTokens = [
    'HARITHA ENTERPRISES',
    'WHITEFIELD',
    'Nandish',
    'Kiran Staff',
    'Murthy Rao',
    '+91 98480 12345',
    q1Num,
    '07/12/2026',
    'Studio Design Lab',
    formatFollowUpDate('2026-12-20'),
  ];
  let lastIdx = -1;
  for (const token of orderedTokens) {
    const idx = htmlWithOpts.indexOf(token, lastIdx + 1);
    if (idx === -1) {
      throw new Error(`Missing or out-of-order PDF HTML token: ${token}`);
    }
    lastIdx = idx;
  }

  const htmlWithoutOpts = await generateQuotationHtml(q2);
  if (htmlWithoutOpts.includes('Ref. Architect:') || htmlWithoutOpts.includes('Next Follow-up:')) {
    throw new Error('Empty optional fields must not render blank labels in PDF');
  }

  const expectedNote10 =
    'This quotation is auto-generated through our website. In case of any technical errors or discrepancies, kindly report them to the store. We regret the inconvenience and appreciate your understanding';

  // Verify new logo, official Bosch/Siemens logo assets, tight spacing, new 10th line, and removed signature area in HTML
  if (
    !htmlWithOpts.includes('header-logo') ||
    !htmlWithOpts.includes('brand-logo-bosch') ||
    !htmlWithOpts.includes('brand-logo-siemens') ||
    htmlWithOpts.includes('justify-content: space-between;\n      min-height: 279mm;') ||
    htmlWithOpts.includes('Prices are generated automatically. Please verify with the store.') ||
    !htmlWithOpts.includes(expectedNote10) ||
    htmlWithOpts.includes('Authorized Signatory') ||
    htmlWithOpts.includes('Authorised Signature')
  ) {
    throw new Error('Expected Haritha logo, official Bosch/Siemens logos, compact spacing, new note 10, and no signature in HTML');
  }
  if (!htmlWithOpts.includes('data:image/webp;base64,') && !htmlWithOpts.includes('data:image/png;base64,')) {
    throw new Error('Expected high-resolution embedded image in HTML');
  }

  // Verify BrandBadge UI component uses official embedded Bosch/Siemens SVG logos instead of the old H-circle SVG
  const brandBadgeSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'BrandBadge.tsx'), 'utf-8');
  if (
    !brandBadgeSrc.includes('BOSCH_LOGO_SVG_B64') ||
    !brandBadgeSrc.includes('SIEMENS_LOGO_SVG_B64') ||
    brandBadgeSrc.includes('M8.5 7.2v9.6')
  ) {
    throw new Error('Expected BrandBadge.tsx to render official embedded Bosch and Siemens SVG logos without H-circle SVG');
  }

  const pdfBuffer = await generateQuotationPdf(fetchedQ1);
  const outPdf = path.join(__dirname, '..', 'test_features_quotation.pdf');
  fs.writeFileSync(outPdf, pdfBuffer);
  console.log(`✓ Generated Puppeteer PDF (${pdfBuffer.length} bytes) at ${outPdf}`);

  const jsPdfBuffer = await generateJsPdfFallback(fetchedQ1);
  const outJsPdf = path.join(__dirname, '..', 'test_features_jspdf.pdf');
  fs.writeFileSync(outJsPdf, jsPdfBuffer);
  if (jsPdfBuffer.length < 100000) {
    throw new Error(`Expected high-res image inside jsPDF (got only ${jsPdfBuffer.length} bytes)`);
  }
  console.log(`✓ Generated High-Res jsPDF Fallback (${jsPdfBuffer.length} bytes) at ${outJsPdf}\n`);

  // 10 & 11: Official MRP-Only Product Search & Editable Best Price
  console.log('--- 10 & 11: Official MRP-Only Search (SMS6ZCW37Q) & Two-Way Pricing ---');
  const searchRes = await searchOfficialProduct('SMS6ZCW37Q', 'BOSCH', true);
  if (!searchRes.product) {
    throw new Error('Failed to fetch SMS6ZCW37Q from Bosch official website');
  }
  console.log(`Fetched SMS6ZCW37Q MRP: ₹${searchRes.product.mrp} (official URL: ${searchRes.product.officialUrl})`);
  if (searchRes.product.mrp !== 125990) {
    throw new Error(`Expected official MRP 125990 for SMS6ZCW37Q (not discounted price 108351), got ${searchRes.product.mrp}`);
  }
  if ('bestPrice' in (searchRes.product as any)) {
    throw new Error('OfficialProduct must NOT include bestPrice');
  }
  const discCalc = calculateFromDiscount(searchRes.product.mrp, 25, 1);
  const manualCalc = calculateFromBestPrice(searchRes.product.mrp, 95000, 2);
  if (discCalc.bestPrice <= 0 || manualCalc.totalPrice !== 190000) {
    throw new Error('Two-way pricing calculation mismatch');
  }
  console.log('✓ Official MRP-only extraction and two-way pricing verified.\n');

  // 13: Legacy Quotation Compatibility
  console.log('--- 13: Legacy Quotation Opening Compatibility ---');
  const db = getDb();
  const legacyId = `legacy-${ts}`;
  const legacyNum = await getNextQuotationNumber();
  db.prepare(`
    INSERT INTO quotations (
      id, quotation_number, quotation_date, store, customer_name, customer_phone, customer_email, customer_address,
      total_qty, total_mrp, total_discount, grand_total, notes, bank_details, company_info, created_at, updated_at, status
    ) VALUES (?, ?, '18/08/2026', 'Whitefield', 'Legacy Customer', '', '', '', 1, 50000, 10000, 40000, '[]', '{}', '{"companyName":"HARITHA ENTERPRISES"}', ?, ?, 'GENERATED')
  `).run(legacyId, legacyNum, new Date().toISOString(), new Date().toISOString());
  await incrementQuotationSequence();

  const legacyFetched = await getQuotationById(legacyId);
  if (!legacyFetched || legacyFetched.customer.name !== 'Legacy Customer') {
    throw new Error('Legacy quotation failed to load');
  }
  const legacyPdf = await generateQuotationPdf(legacyFetched);
  if (legacyPdf.length < 1000) {
    throw new Error('Legacy quotation PDF failed to generate');
  }
  console.log(`✓ Legacy quotation (${legacyNum}) loaded and generated PDF (${legacyPdf.length} bytes) cleanly.\n`);

  console.log('=== ALL 13 FEATURE TESTS PASSED 100%! ===');
}

runTests().catch((err) => {
  console.error('Feature test failure:', err);
  process.exit(1);
});
