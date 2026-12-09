import { createQuotation, getQuotationById, getAllQuotations, duplicateQuotation, getNextQuotationNumber, getSettings } from '../src/lib/db';
import { generateQuotationHtml, generateQuotationPdf } from '../src/lib/pdf/pdfGenerator';
import { Quotation, QuotationItem } from '../src/lib/types';
import fs from 'fs';
import path from 'path';

function createSampleItem(): QuotationItem {
  return {
    id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    slNo: 1,
    brand: 'BOSCH',
    category: 'HOB',
    model: 'PNV9B6G20I',
    productName: 'Series 6 Gas hob 90 cm Tempered glass, Black',
    imageUrl: '',
    specifications: ['90 cm Tempered glass', '5 Gas burners'],
    qty: 1,
    mrp: 78990,
    discountType: 'PERCENTAGE',
    discountValue: 30,
    discountAmount: 23697,
    bestPrice: 55293,
    totalPrice: 55293,
    isManualOverride: false,
  };
}

async function runStoreTests() {
  console.log('=== HARITHA ENTERPRISES — STORE SELECTION & HEADER VALIDATION ===\n');

  const settings = await getSettings();

  // -------------------------------------------------------------
  // TEST 1: Whitefield Store PDF Verification
  // -------------------------------------------------------------
  console.log('--- TEST 1: Whitefield Store Quotation & PDF ---');
  const quoteWhitefield: Quotation = {
    id: `store-wf-${Date.now()}`,
    quotationNumber: await getNextQuotationNumber(),
    date: '23/08/2026',
    store: 'Whitefield',
    customer: {
      name: 'Ramesh Naidu',
      phone: '+91 98480 11111',
      email: 'ramesh@example.com',
      address: 'Whitefield, Bangalore',
      date: '23/08/2026',
      store: 'Whitefield',
    },
    items: [createSampleItem()],
    totalQty: 1,
    totalMrp: 78990,
    totalDiscount: 23697,
    grandTotal: 55293,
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

  await createQuotation(quoteWhitefield);
  const htmlWF = await generateQuotationHtml(quoteWhitefield);
  if (!htmlWF.includes('HARITHA ENTERPRISES')) throw new Error('TEST 1 Failed: Missing HARITHA ENTERPRISES');
  if (!htmlWF.includes('Whitefield')) throw new Error('TEST 1 Failed: Missing Whitefield store in HTML');
  if (htmlWF.includes('BOSCH | SIEMENS HOME APPLIANCES')) throw new Error('TEST 1 Failed: Header should not contain brand subtitle');
  console.log('TEST 1: PASSED (Whitefield header verified) ✓\n');

  // -------------------------------------------------------------
  // TEST 2: Battarahalli Store PDF Verification
  // -------------------------------------------------------------
  console.log('--- TEST 2: Battarahalli Store Quotation & PDF ---');
  const quoteBattarahalli: Quotation = {
    ...quoteWhitefield,
    id: `store-bt-${Date.now()}`,
    quotationNumber: await getNextQuotationNumber(),
    store: 'Battarahalli',
    customer: {
      ...quoteWhitefield.customer,
      store: 'Battarahalli',
    },
    items: [createSampleItem()],
  };

  await createQuotation(quoteBattarahalli);
  const htmlBT = await generateQuotationHtml(quoteBattarahalli);
  if (!htmlBT.includes('HARITHA ENTERPRISES')) throw new Error('TEST 2 Failed: Missing HARITHA ENTERPRISES');
  if (!htmlBT.toUpperCase().includes('BATTARAHALLI')) throw new Error('TEST 2 Failed: Missing Battarahalli store in HTML');
  console.log('TEST 2: PASSED (Battarahalli header verified) ✓\n');

  // -------------------------------------------------------------
  // TEST 3: Basavanagudi Store PDF Verification
  // -------------------------------------------------------------
  console.log('--- TEST 3: Basavanagudi Store Quotation & PDF ---');
  const quoteBasavanagudi: Quotation = {
    ...quoteWhitefield,
    id: `store-bg-${Date.now()}`,
    quotationNumber: await getNextQuotationNumber(),
    store: 'Basavanagudi',
    customer: {
      ...quoteWhitefield.customer,
      store: 'Basavanagudi',
    },
    items: [createSampleItem()],
  };

  await createQuotation(quoteBasavanagudi);
  const htmlBG = await generateQuotationHtml(quoteBasavanagudi);
  if (!htmlBG.includes('HARITHA ENTERPRISES')) throw new Error('TEST 3 Failed: Missing HARITHA ENTERPRISES');
  if (!htmlBG.toUpperCase().includes('BASAVANAGUDI')) throw new Error('TEST 3 Failed: Missing Basavanagudi store in HTML');
  console.log('TEST 3: PASSED (Basavanagudi header verified) ✓\n');

  // -------------------------------------------------------------
  // TEST 4: Database Persistence & History Search
  // -------------------------------------------------------------
  console.log('--- TEST 4: Database Persistence & Store Query ---');
  const fetchedWF = await getQuotationById(quoteWhitefield.id);
  if (!fetchedWF || fetchedWF.store !== 'Whitefield') {
    throw new Error(`TEST 4 Failed: Expected Whitefield, got ${fetchedWF?.store}`);
  }
  const fetchedBT = await getQuotationById(quoteBattarahalli.id);
  if (!fetchedBT || fetchedBT.store !== 'Battarahalli') {
    throw new Error(`TEST 4 Failed: Expected Battarahalli, got ${fetchedBT?.store}`);
  }
  const fetchedBG = await getQuotationById(quoteBasavanagudi.id);
  if (!fetchedBG || fetchedBG.store !== 'Basavanagudi') {
    throw new Error(`TEST 4 Failed: Expected Basavanagudi, got ${fetchedBG?.store}`);
  }

  const allFilteredWF = await getAllQuotations('Whitefield');
  if (!allFilteredWF.some(q => q.id === quoteWhitefield.id)) {
    throw new Error('TEST 4 Failed: History search by store name failed');
  }
  console.log('TEST 4: PASSED (All 3 stores persisted and retrievable) ✓\n');

  // -------------------------------------------------------------
  // TEST 5: Duplication and Store Independence
  // -------------------------------------------------------------
  console.log('--- TEST 5: Duplication & Independent Store Change ---');
  const duplicated = await duplicateQuotation(quoteWhitefield.id);
  if (!duplicated || duplicated.store !== 'Whitefield') {
    throw new Error('TEST 5 Failed: Duplicated quotation did not retain original store');
  }

  // Verify PDF binary generation for Basavanagudi
  const pdfBufferBG = await generateQuotationPdf(quoteBasavanagudi);
  const outPdfPath = path.join(__dirname, '..', 'sample_basavanagudi_quotation.pdf');
  fs.writeFileSync(outPdfPath, pdfBufferBG);
  console.log(`Generated sample PDF with Basavanagudi store: ${outPdfPath} (${pdfBufferBG.length} bytes)`);

  console.log('TEST 5: PASSED (Duplication and PDF binary generation successful) ✓\n');

  console.log('=== ALL STORE SELECTION TESTS PASSED WITH 100% SUCCESS! ===');
}

runStoreTests().catch(err => {
  console.error('Store test failure:', err);
  process.exit(1);
});
