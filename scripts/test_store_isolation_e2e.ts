import fs from 'fs';
import path from 'path';

const BASE_URL = (process.env.TARGET_URL || 'http://localhost:3000').replace(/\/+$/, '');
const RUN_UI = process.env.RUN_UI !== 'false';

interface StoreCred {
  id: 'whitefield' | 'battarahalli' | 'basavanagudi' | 'hoskote' | 'kolar';
  name: string;
  username: string;
  password: string;
}

const STORE_CREDS: StoreCred[] = [
  { id: 'whitefield', name: 'Whitefield', username: 'whitefield', password: process.env.HARITHA_PASSWORD_WHITEFIELD || 'Haritha@WF2026' },
  { id: 'battarahalli', name: 'Battarahalli', username: 'battarahalli', password: process.env.HARITHA_PASSWORD_BATTARAHALLI || 'Haritha@BH2026' },
  { id: 'basavanagudi', name: 'Basavanagudi', username: 'basavanagudi', password: process.env.HARITHA_PASSWORD_BASAVANAGUDI || 'Haritha@BG2026' },
  { id: 'hoskote', name: 'Hoskote', username: 'hoskote', password: process.env.HARITHA_PASSWORD_HOSKOTE || 'Haritha@HK2026' },
  { id: 'kolar', name: 'Kolar', username: 'kolar', password: process.env.HARITHA_PASSWORD_KOLAR || 'Haritha@KL2026' },
];

const ADMIN_CRED = {
  username: 'admin',
  password: process.env.HARITHA_ADMIN_PASSWORD || 'HarithaAdmin#2026',
};

function assert(cond: any, msg: string) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function login(username: string, password: string): Promise<{ cookie: string; user: any }> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(`Login failed for ${username}: ${res.status} ${JSON.stringify(data)}`);
  }
  const setCookie = res.headers.get('set-cookie') || '';
  const cookie = setCookie.split(';')[0];
  assert(cookie.includes('haritha_session='), `Missing haritha_session cookie for ${username}`);
  assert(!JSON.stringify(data).includes('password'), `Password leaked in login response for ${username}`);
  return { cookie, user: data.user };
}

async function runApiTests() {
  console.log(`\n=== E2E STORE LOGIN, ISOLATION, HISTORY & PDF VERIFICATION (${BASE_URL}) ===\n`);

  // A. Unauthenticated protections
  console.log('--- A. Unauthenticated Access Protection ---');
  const unauthApi = await fetch(`${BASE_URL}/api/quotations`);
  assert(unauthApi.status === 401, `Expected 401 on unauth /api/quotations, got ${unauthApi.status}`);
  const unauthPage = await fetch(`${BASE_URL}/history`, { redirect: 'manual' });
  assert(unauthPage.status === 307 || unauthPage.status === 302, `Expected redirect on unauth /history, got ${unauthPage.status}`);
  assert((unauthPage.headers.get('location') || '').includes('/login'), 'Expected redirect to /login');
  const badLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'whitefield', password: 'WrongPassword123' }),
  });
  assert(badLogin.status === 401, `Expected 401 on invalid password, got ${badLogin.status}`);
  console.log('✓ Unauthenticated API/page requests and invalid passwords properly rejected.\n');

  // B. Login all 5 stores + Admin & fetch store-specific sales persons
  console.log('--- B. All 5 Store Logins & Store-Specific Sales Person Enforcement ---');
  const sessions: Record<string, { cookie: string; user: any; salesPersons: any[]; createdQuote?: any }> = {};
  const salesPersonNameMap = new Map<string, string>(); // spName -> storeId

  for (const s of STORE_CREDS) {
    const sess = await login(s.username, s.password);
    assert(sess.user.role === 'STORE', `Expected STORE role for ${s.id}`);
    assert(sess.user.storeId === s.id, `Expected storeId=${s.id}, got ${sess.user.storeId}`);

    const spRes = await fetch(`${BASE_URL}/api/sales-persons`, { headers: { Cookie: sess.cookie } });
    assert(spRes.status === 200, `Expected 200 on /api/sales-persons for ${s.id}`);
    const spData = await spRes.json();
    assert(Array.isArray(spData.salesPersons) && spData.salesPersons.length > 0, `Expected sales persons for ${s.id}`);
    for (const sp of spData.salesPersons) {
      assert(sp.storeId === s.id, `Leaked sales person ${sp.name} (${sp.storeId}) into ${s.id}`);
      salesPersonNameMap.set(sp.name.toLowerCase(), s.id);
    }

    // Attempt cross-store sales-person query
    const otherStore = s.id === 'whitefield' ? 'kolar' : 'whitefield';
    const crossSpRes = await fetch(`${BASE_URL}/api/sales-persons?storeId=${otherStore}`, {
      headers: { Cookie: sess.cookie },
    });
    assert(crossSpRes.status === 403, `Expected 403 when ${s.id} requests ${otherStore} sales persons, got ${crossSpRes.status}`);

    sessions[s.id] = { ...sess, salesPersons: spData.salesPersons };
    console.log(`✓ ${s.name}: logged in, ${spData.salesPersons.length} store-specific sales person(s): [${spData.salesPersons.map((x: any) => x.name).join(', ')}]`);
  }

  const adminSess = await login(ADMIN_CRED.username, ADMIN_CRED.password);
  assert(adminSess.user.role === 'ADMIN', 'Expected ADMIN role for admin login');
  console.log('✓ Admin: logged in with full role.\n');

  // C. Admin credential endpoint protection & zero password exposure
  console.log('--- C. Admin Endpoint Protection & Zero Password Exposure ---');
  const storeCredsAttempt = await fetch(`${BASE_URL}/api/admin/credentials`, {
    headers: { Cookie: sessions.whitefield.cookie },
  });
  assert(storeCredsAttempt.status === 403, `Store user must get 403 on /api/admin/credentials, got ${storeCredsAttempt.status}`);
  const adminCredsRes = await fetch(`${BASE_URL}/api/admin/credentials`, {
    headers: { Cookie: adminSess.cookie },
  });
  assert(adminCredsRes.status === 200, `Admin expected 200 on /api/admin/credentials`);
  const adminCredsBody = await adminCredsRes.text();
  assert(!adminCredsBody.includes('password_hash') && !adminCredsBody.includes('scrypt:'), 'Password hashes must never appear in API responses');
  const adminCredsData = JSON.parse(adminCredsBody);
  assert(
    adminCredsData.accounts.length === 5 && adminCredsData.accounts.every((a: any) => a.role === 'STORE'),
    'Expected strictly the 5 STORE accounts in /api/admin/credentials'
  );
  console.log('✓ /api/admin/credentials restricted to Admin and returns zero password/hash data.\n');

  // D. Fetch Bosch & Siemens product sample & create 1 quotation in EVERY one of the 5 stores
  console.log('--- D. Creating Test Quotations Across All 5 Stores & Tamper Rejections ---');
  const boschSearch = await (await fetch(`${BASE_URL}/api/products/search?model=PNV9B6G20I`, { headers: { Cookie: sessions.whitefield.cookie } })).json();
  const siemensSearch = await (await fetch(`${BASE_URL}/api/products/search?model=EP9B6VG20I`, { headers: { Cookie: sessions.whitefield.cookie } })).json();
  assert(boschSearch.found && siemensSearch.found, 'Failed to fetch PNV9B6G20I / EP9B6VG20I product data');

  // Test rejection: Whitefield trying to create quotation for Battarahalli
  const spoofStoreRes = await fetch(`${BASE_URL}/api/quotations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: sessions.whitefield.cookie },
    body: JSON.stringify({
      store: 'Battarahalli',
      salesPersonName: sessions.whitefield.salesPersons[0].name,
      quotationCreatedBy: 'Tamper Check',
      customer: { name: 'Tamper Customer', date: '08/12/2026', store: 'Battarahalli', phone: '', email: '', address: '' },
      items: [{ ...boschSearch.product, qty: 1, discountValue: 20 }],
    }),
  });
  assert(spoofStoreRes.status === 403, `Expected 403 when Whitefield spoofs store=Battarahalli, got ${spoofStoreRes.status}`);

  // Test rejection: Whitefield trying to use Kolar sales person
  const kolarSpName = sessions.kolar.salesPersons[0].name;
  const spoofSpRes = await fetch(`${BASE_URL}/api/quotations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: sessions.whitefield.cookie },
    body: JSON.stringify({
      store: 'Whitefield',
      salesPersonName: kolarSpName,
      quotationCreatedBy: 'Tamper Check',
      customer: { name: 'Tamper SP', date: '08/12/2026', store: 'Whitefield', phone: '', email: '', address: '' },
      items: [{ ...boschSearch.product, qty: 1, discountValue: 20 }],
    }),
  });
  assert(spoofSpRes.status === 403, `Expected 403 when Whitefield submits Kolar salesperson (${kolarSpName}), got ${spoofSpRes.status}`);

  const ts = Date.now();
  for (const s of STORE_CREDS) {
    const sess = sessions[s.id];
    const spName = sess.salesPersons[0].name;
    const custName = `Iso_${s.name}_${ts}`;
    const createRes = await fetch(`${BASE_URL}/api/quotations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sess.cookie },
      body: JSON.stringify({
        store: s.name,
        salesPersonName: spName,
        quotationCreatedBy: `${s.name} Tester`,
        customer: {
          name: custName,
          phone: '+91 90000 11111',
          email: '',
          address: s.name,
          date: '08/12/2026',
          store: s.name,
          salesPersonName: spName,
          quotationCreatedBy: `${s.name} Tester`,
        },
        items: [
          { ...boschSearch.product, qty: 1, discountValue: 25 },
          { ...siemensSearch.product, qty: 1, discountValue: 25 },
        ],
      }),
    });
    const created = await createRes.json();
    assert(createRes.ok && created.quotation?.id, `Create quotation failed for ${s.name}: ${JSON.stringify(created)}`);
    assert(created.quotation.storeId === s.id, `Expected storeId=${s.id}, got ${created.quotation.storeId}`);
    sess.createdQuote = created.quotation;
    console.log(`✓ Created ${created.quotation.quotationNumber} in ${s.name} (SalesPerson: ${spName})`);
  }
  console.log('');

  // E. Strict 5x5 Cross-Store Data Isolation Matrix
  console.log('--- E. Strict 5x5 Cross-Store Data Isolation Matrix ---');
  for (const viewer of STORE_CREDS) {
    const vCookie = sessions[viewer.id].cookie;
    const listRes = await fetch(`${BASE_URL}/api/quotations`, { headers: { Cookie: vCookie } });
    assert(listRes.status === 200, `List failed for ${viewer.id}`);
    const listData = await listRes.json();
    const rows: any[] = listData.quotations || [];

    // Must contain own created quotation and NO other store's quotations
    assert(rows.some((r) => r.id === sessions[viewer.id].createdQuote.id), `Own quote missing from ${viewer.id} list`);
    for (const r of rows) {
      assert(r.storeId === viewer.id && r.store === viewer.name, `CROSS-STORE LEAK: ${viewer.id} saw ${r.quotationNumber} (${r.storeId})`);
    }

    // Attempt direct ID access against every OTHER store
    for (const owner of STORE_CREDS) {
      if (owner.id === viewer.id) continue;
      const foreignId = sessions[owner.id].createdQuote.id;
      const g = await fetch(`${BASE_URL}/api/quotations/${foreignId}`, { headers: { Cookie: vCookie } });
      assert(g.status === 403, `${viewer.id} GET ${owner.id} quote returned ${g.status}, expected 403`);

      const p = await fetch(`${BASE_URL}/api/quotations/${foreignId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: vCookie },
        body: JSON.stringify({ status: 'Lost', source: 'sales-history' }),
      });
      assert(p.status === 403, `${viewer.id} PATCH ${owner.id} quote returned ${p.status}, expected 403`);

      const pdf = await fetch(`${BASE_URL}/api/quotations/${foreignId}/pdf`, { headers: { Cookie: vCookie } });
      assert(pdf.status === 403, `${viewer.id} PDF ${owner.id} quote returned ${pdf.status}, expected 403`);

      const dup = await fetch(`${BASE_URL}/api/quotations/${foreignId}/duplicate`, {
        method: 'POST',
        headers: { Cookie: vCookie },
      });
      assert(dup.status === 403, `${viewer.id} DUPLICATE ${owner.id} quote returned ${dup.status}, expected 403`);

      const del = await fetch(`${BASE_URL}/api/quotations/${foreignId}`, {
        method: 'DELETE',
        headers: { Cookie: vCookie },
      });
      assert(del.status === 403, `${viewer.id} DELETE ${owner.id} quote returned ${del.status}, expected 403`);

      const listSpoof = await fetch(`${BASE_URL}/api/quotations?storeId=${owner.id}`, {
        headers: { Cookie: vCookie },
      });
      assert(listSpoof.status === 403, `${viewer.id} list?storeId=${owner.id} returned ${listSpoof.status}, expected 403`);
    }
    console.log(`✓ ${viewer.name}: zero foreign quotations visible; all direct ID/URL tamper attempts blocked with 403.`);
  }
  console.log('');

  // F. Status Update & Main History Block + Filename & Actual PDF Verification
  console.log('--- F. Status Sync, Main History Block & Downloaded PDF Check ---');
  const wfQuote = sessions.whitefield.createdQuote;
  const blockedHistoryPatch = await fetch(`${BASE_URL}/api/quotations/${wfQuote.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: sessions.whitefield.cookie },
    body: JSON.stringify({ status: 'Order Taken', source: 'quotation-history' }),
  });
  assert(blockedHistoryPatch.status === 403, 'Expected 403 when PATCH claims source=quotation-history');

  const salesPatch = await fetch(`${BASE_URL}/api/quotations/${wfQuote.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: sessions.whitefield.cookie },
    body: JSON.stringify({ status: 'Order Taken', source: 'sales-history' }),
  });
  assert(salesPatch.status === 200, 'Expected 200 on Sales History PATCH');

  const wfListAfter = await (await fetch(`${BASE_URL}/api/quotations`, { headers: { Cookie: sessions.whitefield.cookie } })).json();
  const updatedRow = wfListAfter.quotations.find((x: any) => x.id === wfQuote.id);
  assert(updatedRow?.status === 'Order Taken', 'Updated status must immediately reflect in /api/quotations');

  // PDF Download Check (Whitefield + Hoskote)
  for (const sId of ['whitefield', 'hoskote'] as const) {
    const q = sessions[sId].createdQuote;
    const pdfRes = await fetch(`${BASE_URL}/api/quotations/${q.id}/pdf`, { headers: { Cookie: sessions[sId].cookie } });
    assert(pdfRes.status === 200, `PDF download failed for ${sId}: ${pdfRes.status}`);
    const disp = pdfRes.headers.get('content-disposition') || '';
    const expectedDate = q.createdAt.slice(0, 10);
    const expectedName = `Iso_${sessions[sId].user.storeName}_${ts}_${q.quotationNumber}_${expectedDate}.pdf`;
    assert(disp.includes(expectedName), `Expected filename "${expectedName}", got "${disp}"`);
    const buf = Buffer.from(await pdfRes.arrayBuffer());
    assert(buf.length > 50000, `PDF unexpectedly small (${buf.length} bytes)`);
    if (sId === 'hoskote') {
      const outPath = path.join(process.cwd(), 'test_e2e_hoskote.pdf');
      fs.writeFileSync(outPath, buf);
      console.log(`✓ Saved downloaded ${sId} PDF (${buf.length} bytes, filename: ${expectedName}) -> ${outPath}`);
    } else {
      console.log(`✓ Verified downloaded ${sId} PDF (${buf.length} bytes, filename: ${expectedName})`);
    }
  }

  // G. Headless Browser UI Verification (Login, Sales Person dropdown, History View-Only & Read-Only Status, Sales History Editable Status, PDF Modal Notes/No-Signature)
  if (RUN_UI) {
    console.log('\n--- G. Headless Browser UI Verification ---');
    const puppeteer = require('puppeteer-core');
    const chromePaths = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ];
    const executablePath = chromePaths.find((p) => fs.existsSync(p));
    assert(!!executablePath, 'No local Chrome/Edge executable found for UI verification');

    const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1366, height: 900 });

      // 1. Login via /login UI as Whitefield
      await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle2' });
      await page.type('#store-username', 'whitefield');
      await page.type('#store-password', STORE_CREDS[0].password);
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }),
        page.click('button[type="submit"]'),
      ]);

      // Verify store badge & locked store dropdown & store-specific sales persons dropdown on /
      await page.waitForSelector('[data-testid="active-store-badge"]', { timeout: 10000 });
      const badgeText = await page.$eval('[data-testid="active-store-badge"]', (el: Element) => el.textContent?.trim());
      assert(badgeText === 'Whitefield', `Expected active store badge 'Whitefield', got '${badgeText}'`);

      const storeSelectDisabled = await page.$eval('select[aria-label="Store Location"]', (el: any) => el.disabled);
      assert(storeSelectDisabled === true, 'Store Location dropdown must be locked for Store user');

      await new Promise((r) => setTimeout(r, 600));
      const spOptions: string[] = await page.$$eval('select[aria-label="Sales Person Name"] option', (opts: any[]) =>
        opts.map((o) => o.textContent.trim()).filter(Boolean)
      );
      assert(spOptions.includes('Nandish'), `Expected Whitefield salesperson Nandish in ${JSON.stringify(spOptions)}`);
      assert(!spOptions.includes('Kiran Kumar') && !spOptions.includes('Santosh K'), `Other store salespersons leaked: ${JSON.stringify(spOptions)}`);
      console.log('✓ UI Login & Quotation Form: Whitefield locked, store-specific sales person dropdown verified.');

      // 2. Main Quotation History (/history): View-only, NO Download, Read-Only Status
      await page.goto(`${BASE_URL}/history`, { waitUntil: 'networkidle2' });
      await page.waitForSelector('table tbody tr', { timeout: 10000 });

      const historyChecks = await page.evaluate(() => {
        const downloadLinks = Array.from(document.querySelectorAll('a[href*="/pdf"], a[download], button')).filter((el) =>
          (el.textContent || '').toLowerCase().includes('download')
        );
        const statusSelectsInTable = document.querySelectorAll('table tbody select');
        const viewButtons = Array.from(document.querySelectorAll('table tbody button')).filter((b) =>
          (b.textContent || '').toLowerCase().includes('view')
        );
        const statusSpans = document.querySelectorAll('table tbody span[aria-label^="Status for "]');
        const storeCells = Array.from(document.querySelectorAll('table tbody tr td:nth-child(3)')).map((td) => td.textContent?.trim());
        return {
          downloadCount: downloadLinks.length,
          statusSelectCount: statusSelectsInTable.length,
          viewButtonCount: viewButtons.length,
          statusSpanCount: statusSpans.length,
          storeCells,
        };
      });
      assert(historyChecks.downloadCount === 0, `Main Quotation History must have 0 Download options, found ${historyChecks.downloadCount}`);
      assert(historyChecks.statusSelectCount === 0, `Main Quotation History status must be read-only (0 <select>), found ${historyChecks.statusSelectCount}`);
      assert(historyChecks.viewButtonCount > 0, 'Main Quotation History must have View buttons');
      assert(historyChecks.statusSpanCount > 0, 'Main Quotation History must keep read-only status badges visible');
      assert(historyChecks.storeCells.every((s: string | undefined) => s === 'Whitefield'), `Non-Whitefield store row appeared in Whitefield History: ${JSON.stringify(historyChecks.storeCells.slice(0, 5))}`);

      // Open View modal from /history and check no Download button, no Authorized Signatory, exact Note 10
      await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('table tbody button')).find((b) =>
          (b.textContent || '').toLowerCase().includes('view')
        ) as HTMLButtonElement | undefined;
        btn?.click();
      });
      await page.waitForSelector('.fixed', { timeout: 8000 });
      await new Promise((r) => setTimeout(r, 300));
      const modalText = await page.$eval('.fixed', (el: Element) => el.textContent || '');
      assert(!modalText.includes('Download PDF'), 'View modal in Main History must not show Download PDF');
      assert(!modalText.includes('Authorized Signatory') && !modalText.includes('Authorised Signature'), 'Signature section must be removed');
      assert(
        modalText.includes('This quotation is auto-generated through our website. In case of any technical errors or discrepancies, kindly report them to the store. We regret the inconvenience and appreciate your understanding'),
        'Exact 10th instruction sentence missing from preview modal'
      );
      assert(!modalText.includes('Prices are generated automatically. Please verify with the store.'), 'Old 10th line still present');
      console.log('✓ Main Quotation History UI: View-only modal, no Download, read-only status, updated Note 10, no Signature.');

      // 3. Sales History (/sales-history): Editable Status Dropdown
      await page.goto(`${BASE_URL}/sales-history`, { waitUntil: 'networkidle2' });
      await page.waitForSelector(`select[aria-label="Status for ${wfQuote.quotationNumber}"]`, { timeout: 10000 });
      await page.select(`select[aria-label="Status for ${wfQuote.quotationNumber}"]`, 'Still Follow Up');
      await new Promise((r) => setTimeout(r, 800));
      const checkRes = await fetch(`${BASE_URL}/api/quotations/${wfQuote.id}`, {
        headers: { Cookie: sessions.whitefield.cookie },
      });
      const checkQ = await checkRes.json();
      assert(checkQ.quotation?.status === 'Still Follow Up', 'Sales History UI status edit did not persist');
      console.log('✓ Sales History UI: Editable status dropdown persisted to DB and synced.');

      // 4. Logout & Login as Admin to verify all 5 stores in dropdown & Settings access
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }),
        page.click('button[title="Log out"]'),
      ]);
      await page.waitForSelector('#store-username', { timeout: 8000 });
      await page.type('#store-username', 'admin');
      await page.type('#store-password', ADMIN_CRED.password);
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }),
        page.click('button[type="submit"]'),
      ]);
      await page.waitForSelector('select[aria-label="Store Location"]', { timeout: 10000 });
      const adminStores: string[] = await page.$$eval('select[aria-label="Store Location"] option', (opts: any[]) =>
        opts.map((o) => o.textContent.trim())
      );
      for (const s of STORE_CREDS) {
        assert(adminStores.includes(s.name), `Store ${s.name} missing from store dropdown`);
      }
      console.log(`✓ Admin UI: All 5 stores present in dropdown (${STORE_CREDS.map((x) => x.name).join(', ')}).`);
    } finally {
      await browser.close();
    }
  }

  // Cleanup test quotations
  console.log('\n--- H. Cleaning up E2E Test Quotations ---');
  for (const s of STORE_CREDS) {
    const q = sessions[s.id].createdQuote;
    if (q?.id) {
      const delRes = await fetch(`${BASE_URL}/api/quotations/${q.id}`, {
        method: 'DELETE',
        headers: { Cookie: sessions[s.id].cookie },
      });
      assert(delRes.ok, `Cleanup delete failed for ${s.id}`);
    }
  }
  console.log('✓ All 5 temporary E2E quotations removed.\n=== ALL E2E ISOLATION, HISTORY, STORE & PDF TESTS PASSED 100%! ===');
}

runApiTests().catch((err) => {
  console.error('\nTEST FAILURE:', err);
  process.exit(1);
});
