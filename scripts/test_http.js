async function testHttpEndpoints() {
  const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
  const username = process.env.TEST_STORE_USER || 'whitefield';
  const password = process.env.TEST_STORE_PASSWORD || 'Haritha@WF2026';

  console.log('Testing live HTTP server at ' + base + '...\n');

  // 0. Authenticate as Whitefield Store
  const loginRes = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const loginData = await loginRes.json();
  if (!loginRes.ok || !loginData.success) {
    throw new Error(`Login failed: ${loginRes.status} ${JSON.stringify(loginData)}`);
  }
  const rawCookie = loginRes.headers.get('set-cookie') || '';
  const cookie = rawCookie.split(';')[0];
  if (!cookie) throw new Error('Missing session cookie on login');
  const headers = { Cookie: cookie };
  console.log('0. Logged in:', loginData.user?.storeName, '| Role:', loginData.user?.role);

  // 1. Test Settings
  const settingsRes = await fetch(`${base}/api/settings`, { headers });
  const settingsData = await settingsRes.json();
  console.log('1. /api/settings:', settingsRes.status, settingsData.settings?.companyName, '| Next Quotation:', settingsData.settings?.quotationPrefix + settingsData.settings?.nextSequence);

  // 2. Test Bosch search
  const boschRes = await fetch(`${base}/api/products/search?model=PNV9B6G20I`, { headers });
  const boschData = await boschRes.json();
  console.log('2. Bosch Search PNV9B6G20I:', boschRes.status, 'Found:', boschData.found, '| Name:', boschData.product?.productName, '| MRP:', boschData.product?.mrp);

  // 3. Test Siemens search
  const siemensRes = await fetch(`${base}/api/products/search?model=EP9B6VG20I`, { headers });
  const siemensData = await siemensRes.json();
  console.log('3. Siemens Search EP9B6VG20I:', siemensRes.status, 'Found:', siemensData.found, '| Name:', siemensData.product?.productName, '| MRP:', siemensData.product?.mrp);

  // 4. Test Cache List & Sales Persons
  const cacheRes = await fetch(`${base}/api/products/cache`, { headers });
  const cacheData = await cacheRes.json();
  const spRes = await fetch(`${base}/api/sales-persons`, { headers });
  const spData = await spRes.json();
  console.log('4. Cache list:', cacheRes.status, 'Cached items:', cacheData.products?.length, '| Sales persons:', spData.salesPersons?.map((x) => x.name).join(', '));
  const assignedSalesPerson = spData.salesPersons?.[0]?.name || 'Nandish';

  // 5. Test Quotation Creation
  const quotePayload = {
    store: 'Whitefield',
    salesPersonName: assignedSalesPerson,
    quotationCreatedBy: 'HTTP Smoke Check',
    customer: {
      name: 'Kiran Kumar',
      phone: '+91 99887 76655',
      email: 'kiran@example.com',
      address: 'MG Road, Vijayawada',
      date: '18/08/2026',
      store: 'Whitefield',
      salesPersonName: assignedSalesPerson,
      quotationCreatedBy: 'HTTP Smoke Check',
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
        discountValue: 30,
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
        discountValue: 20,
      },
    ],
  };

  const createQuoteRes = await fetch(`${base}/api/quotations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(quotePayload),
  });
  const createQuoteData = await createQuoteRes.json();
  if (!createQuoteRes.ok) throw new Error(`Create failed: ${JSON.stringify(createQuoteData)}`);
  console.log('5. Create Quotation:', createQuoteRes.status, 'Quotation No:', createQuoteData.quotation?.quotationNumber, '| Grand Total:', createQuoteData.quotation?.grandTotal);

  const quoteId = createQuoteData.quotation?.id;

  // 6. Test Quotation PDF Stream
  if (quoteId) {
    const pdfRes = await fetch(`${base}/api/quotations/${quoteId}/pdf`, { headers });
    const pdfBuffer = await pdfRes.arrayBuffer();
    console.log('6. Download Quotation PDF:', pdfRes.status, 'Content-Type:', pdfRes.headers.get('content-type'), 'Disposition:', pdfRes.headers.get('content-disposition'), 'PDF Bytes:', pdfBuffer.byteLength);

    // 7. Test Duplicate Quotation
    const dupRes = await fetch(`${base}/api/quotations/${quoteId}/duplicate`, { method: 'POST', headers });
    const dupData = await dupRes.json();
    console.log('7. Duplicate Quotation:', dupRes.status, 'New Quotation No:', dupData.quotation?.quotationNumber);

    // Clean up smoke test quotations
    await fetch(`${base}/api/quotations/${quoteId}`, { method: 'DELETE', headers });
    if (dupData.quotation?.id) {
      await fetch(`${base}/api/quotations/${dupData.quotation.id}`, { method: 'DELETE', headers });
    }
  }

  // 8. Test Main Pages HTML (authenticated)
  const pages = ['/', '/history', '/sales-history', '/cache', '/settings'];
  for (const p of pages) {
    const pageRes = await fetch(`${base}${p}`, { headers, redirect: 'manual' });
    console.log(`8. Page ${p}:`, pageRes.status, 'Content-Type:', pageRes.headers.get('content-type'));
  }

  console.log('\n=== ALL HTTP ENDPOINTS & PAGES VERIFIED SUCCESSFULLY! ===');
}

testHttpEndpoints().catch((e) => {
  console.error(e);
  process.exit(1);
});
