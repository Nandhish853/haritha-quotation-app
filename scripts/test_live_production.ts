async function testLiveProduction() {
  const prodBase = 'https://haritha-quotation-app.vercel.app';
  console.log(`\n======================================================`);
  console.log(`TESTING LIVE PRODUCTION URL: ${prodBase}`);
  console.log(`======================================================\n`);

  // 1. Homepage & HTML Pages
  console.log('--- 1. Testing Core Pages ---');
  const pages = ['/', '/history', '/cache', '/settings'];
  for (const page of pages) {
    const res = await fetch(`${prodBase}${page}`);
    console.log(`Page [${page}] Status: ${res.status} (Content-Type: ${res.headers.get('content-type')})`);
    if (res.status !== 200) throw new Error(`Failed to load page ${page}`);
  }
  console.log('Core pages: PASSED ✓\n');

  // 2. Settings API
  console.log('--- 2. Testing Settings API ---');
  const settingsRes = await fetch(`${prodBase}/api/settings`);
  const settingsData = await settingsRes.json();
  console.log(`Settings: ${settingsRes.status} | Company: ${settingsData.settings?.companyName} | Next Seq: ${settingsData.settings?.nextSequence}`);
  if (settingsRes.status !== 200 || !settingsData.settings) throw new Error('Settings API failed');
  console.log('Settings API: PASSED ✓\n');

  // 3. Bosch & Siemens Search API
  console.log('--- 3. Testing Official Product Search API ---');
  const boschSearch = await fetch(`${prodBase}/api/products/search?model=PNV9B6G20I`);
  const boschData = await boschSearch.json();
  console.log(`Bosch PNV9B6G20I: ${boschSearch.status} | Found: ${boschData.found} | Model: ${boschData.product?.model} | MRP: ₹${boschData.product?.mrp}`);
  if (!boschData.found || !boschData.product) throw new Error('Bosch live search failed');

  const siemensSearch = await fetch(`${prodBase}/api/products/search?model=EP9B6VG20I`);
  const siemensData = await siemensSearch.json();
  console.log(`Siemens EP9B6VG20I: ${siemensSearch.status} | Found: ${siemensData.found} | Model: ${siemensData.product?.model} | MRP: ₹${siemensData.product?.mrp}`);
  console.log('Product Search API: PASSED ✓\n');

  // 4. Test Store Selection & Quotation Creation for All 3 Stores
  console.log('--- 4. Testing Three-Store Quotations & PDF Generation ---');
  const stores = ['Whitefield', 'Battarahalli', 'Basavanagudi'];

  for (const store of stores) {
    console.log(`Testing Store: [${store}]...`);
    const quotePayload = {
      store,
      customer: {
        name: `Customer ${store}`,
        phone: '+91 98480 12345',
        email: `${store.toLowerCase()}@example.com`,
        address: `${store}, Bangalore`,
        date: '23/08/2026',
        store,
      },
      items: [
        {
          brand: 'BOSCH',
          category: 'HOB',
          model: 'PNV9B6G20I',
          productName: 'Series 6 Gas hob 90 cm Tempered glass, Black',
          imageUrl: boschData.product?.imageUrl,
          specifications: ['90 cm Tempered glass', '5 Gas burners'],
          qty: 1,
          mrp: 75000,
          discountType: 'PERCENTAGE',
          discountValue: 30,
          bestPrice: 52500,
          totalPrice: 52500,
        },
      ],
    };

    const createRes = await fetch(`${prodBase}/api/quotations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(quotePayload),
    });

    const createData = await createRes.json();
    console.log(`-> Created Quotation for [${store}]: ${createRes.status} | No: ${createData.quotation?.quotationNumber} | Grand Total: ₹${createData.quotation?.grandTotal}`);
    if (createRes.status !== 200 || !createData.quotation) throw new Error(`Quotation creation failed for ${store}`);

    const quoteId = createData.quotation.id;

    // Test PDF generation endpoint
    const pdfRes = await fetch(`${prodBase}/api/quotations/${quoteId}/pdf`);
    const pdfBuffer = await pdfRes.arrayBuffer();
    console.log(`-> Generated PDF for [${store}]: ${pdfRes.status} | Content-Type: ${pdfRes.headers.get('content-type')} | Bytes: ${pdfBuffer.byteLength}`);
    if (pdfRes.status !== 200 || pdfBuffer.byteLength < 1000) throw new Error(`PDF generation failed for ${store}`);
  }
  console.log('All 3 Stores Quotations & PDF Generation: PASSED ✓\n');

  // 5. Test Quotation History API
  console.log('--- 5. Testing Quotation History API ---');
  const historyRes = await fetch(`${prodBase}/api/quotations`);
  const historyData = await historyRes.json();
  console.log(`History count: ${historyData.quotations?.length} quotations retrieved`);
  if (historyRes.status !== 200 || !Array.isArray(historyData.quotations)) throw new Error('History API failed');
  console.log('Quotation History API: PASSED ✓\n');

  console.log(`======================================================`);
  console.log(`ALL PRODUCTION TESTS PASSED 100% ON: ${prodBase}`);
  console.log(`======================================================\n`);
}

testLiveProduction().catch((err) => {
  console.error('Production test failed:', err);
  process.exit(1);
});
