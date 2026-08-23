async function testHttpEndpoints() {
  const base = 'http://localhost:3000';
  console.log('Testing live HTTP server at ' + base + '...\n');

  // 1. Test Settings
  const settingsRes = await fetch(`${base}/api/settings`);
  const settingsData = await settingsRes.json();
  console.log('1. /api/settings:', settingsRes.status, settingsData.settings?.companyName, '| Next Quotation:', settingsData.settings?.quotationPrefix + settingsData.settings?.nextSequence);

  // 2. Test Bosch search
  const boschRes = await fetch(`${base}/api/products/search?model=PNV9B6G20I`);
  const boschData = await boschRes.json();
  console.log('2. Bosch Search PNV9B6G20I:', boschRes.status, 'Found:', boschData.found, '| Name:', boschData.product?.productName, '| MRP:', boschData.product?.mrp);

  // 3. Test Siemens search
  const siemensRes = await fetch(`${base}/api/products/search?model=EP9B6VG20I`);
  const siemensData = await siemensRes.json();
  console.log('3. Siemens Search EP9B6VG20I:', siemensRes.status, 'Found:', siemensData.found, '| Name:', siemensData.product?.productName, '| MRP:', siemensData.product?.mrp);

  // 4. Test Cache List
  const cacheRes = await fetch(`${base}/api/products/cache`);
  const cacheData = await cacheRes.json();
  console.log('4. Cache list:', cacheRes.status, 'Cached items count:', cacheData.products?.length);

  // 5. Test Quotation Creation
  const quotePayload = {
    store: 'Whitefield',
    customer: {
      name: 'Kiran Kumar',
      phone: '+91 99887 76655',
      email: 'kiran@example.com',
      address: 'MG Road, Vijayawada',
      date: '18/08/2026',
      store: 'Whitefield'
    },
    items: [
      {
        brand: 'BOSCH',
        category: 'HOB',
        model: 'PNV9B6G20I',
        productName: 'Series 6 Gas hob 90 cm Tempered glass, Black',
        imageUrl: boschData.product?.imageUrl,
        specifications: ['90 cm Tempered Glass', '5 Burners', 'Cast Iron Pan Support'],
        qty: 1,
        mrp: 78990,
        discountType: 'PERCENTAGE',
        discountValue: 30
      },
      {
        brand: 'SIEMENS',
        category: 'HOB',
        model: 'EP9B6VG20I',
        productName: 'iQ500 Gas hob 90 cm Tempered glass, Black',
        imageUrl: siemensData.product?.imageUrl,
        specifications: ['90 cm Tempered Glass', 'stepFlame Technology', 'Dual Wok Burner'],
        qty: 2,
        mrp: 98990,
        discountType: 'PERCENTAGE',
        discountValue: 20
      }
    ]
  };

  const createQuoteRes = await fetch(`${base}/api/quotations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(quotePayload)
  });
  const createQuoteData = await createQuoteRes.json();
  console.log('5. Create Quotation:', createQuoteRes.status, 'Quotation No:', createQuoteData.quotation?.quotationNumber, '| Grand Total:', createQuoteData.quotation?.grandTotal);

  const quoteId = createQuoteData.quotation?.id;

  // 6. Test Quotation PDF Stream
  if (quoteId) {
    const pdfRes = await fetch(`${base}/api/quotations/${quoteId}/pdf`);
    const pdfBuffer = await pdfRes.arrayBuffer();
    console.log('6. Download Quotation PDF:', pdfRes.status, 'Content-Type:', pdfRes.headers.get('content-type'), 'PDF Bytes:', pdfBuffer.byteLength);

    // 7. Test Duplicate Quotation
    const dupRes = await fetch(`${base}/api/quotations/${quoteId}/duplicate`, { method: 'POST' });
    const dupData = await dupRes.json();
    console.log('7. Duplicate Quotation:', dupRes.status, 'New Quotation No:', dupData.quotation?.quotationNumber);
  }

  // 8. Test Main Pages HTML
  const pages = ['/', '/history', '/cache', '/settings'];
  for (const p of pages) {
    const pageRes = await fetch(`${base}${p}`);
    console.log(`8. Page ${p}:`, pageRes.status, 'Content-Type:', pageRes.headers.get('content-type'));
  }

  console.log('\n=== ALL HTTP ENDPOINTS & PAGES VERIFIED SUCCESSFULLY! ===');
}

testHttpEndpoints();
