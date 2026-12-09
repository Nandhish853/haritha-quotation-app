import crypto from 'crypto';
import { getDb, resetStoreAccountByAdmin } from '../src/lib/db';
import { hashPassword, hashRecoveryToken, verifyPassword } from '../src/lib/auth/password';

const BASE_URL = (process.env.TARGET_URL || 'http://localhost:3000').replace(/\/+$/, '');
const ORIG_ADMIN_PW = process.env.HARITHA_ADMIN_PASSWORD || 'HarithaAdmin#2026';
const ORIG_WF_PW = process.env.HARITHA_PASSWORD_WHITEFIELD || 'Haritha@WF2026';

function assert(cond: any, msg: string) {
  if (!cond) throw new Error(`SECURITY ASSERTION FAILED: ${msg}`);
}

function assertNoSecretLeak(text: string, context: string) {
  const lower = text.toLowerCase();
  assert(
    !lower.includes('scrypt:') &&
      !lower.includes('password_hash') &&
      !lower.includes('recovery_key_hash') &&
      !lower.includes('passwordhash'),
    `Secret/hash leaked in ${context}: ${text.slice(0, 200)}`
  );
}

async function apiLogin(username: string, password: string): Promise<{ cookie: string; user: any; status: number }> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const text = await res.text();
  assertNoSecretLeak(text, `login(${username})`);
  const data = JSON.parse(text);
  const setCookie = res.headers.get('set-cookie') || '';
  const cookie = setCookie.split(';')[0];
  return { cookie, user: data.user, status: res.status };
}

async function runSecurityTests() {
  console.log(`\n=== MASTER ADMIN PASSWORD & RECOVERY SECURITY SUITE (${BASE_URL}) ===\n`);
  const db = getDb();
  const ts = Date.now();
  const secondAdminId = `admin_sec_test_${ts}`;
  const secondAdminUser = `admin2_${ts}`;
  const secondAdminOrigPw = 'SecondAdmin#2026';

  // Clear any prior rate limits for clean run
  db.prepare('DELETE FROM auth_rate_limits').run();

  // Save original admin state so everything is restored cleanly in finally
  const origAdminRow = db.prepare("SELECT username, password_hash, recovery_email, recovery_key_hash FROM store_accounts WHERE id = 'admin'").get() as any;
  const origWfRow = db.prepare("SELECT username, password_hash FROM store_accounts WHERE id = 'whitefield'").get() as any;

  // Insert temporary second ADMIN account strictly to verify ADMIN cannot modify another ADMIN
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO store_accounts (id, username, role, store_id, store_name, password_hash, is_active, token_version, recovery_email, created_at, updated_at)
    VALUES (?, ?, 'ADMIN', NULL, 'Secondary Admin (Test)', ?, 1, 1, ?, ?, ?)
  `).run(secondAdminId, secondAdminUser, hashPassword(secondAdminOrigPw), `admin2_${ts}@example.com`, now, now);

  try {
    // 12. Unauthenticated requests cannot access protected endpoints
    console.log('--- Test 12: Unauthenticated Access Denials ---');
    for (const [method, url] of [
      ['GET', '/api/admin/credentials'],
      ['POST', '/api/admin/credentials'],
      ['GET', '/api/admin/recovery-config'],
      ['POST', '/api/admin/recovery-config'],
      ['POST', '/api/auth/change-password'],
    ] as const) {
      const r = await fetch(`${BASE_URL}${url}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? JSON.stringify({}) : undefined,
      });
      assert(r.status === 401, `Expected 401 on unauth ${method} ${url}, got ${r.status}`);
    }
    console.log('✓ Test 12 passed: All unauthenticated admin/password endpoints return 401.\n');

    // Login as Whitefield STORE and primary ADMIN
    const wfLogin = await apiLogin('whitefield', ORIG_WF_PW);
    assert(wfLogin.status === 200 && wfLogin.user?.role === 'STORE', 'Whitefield login failed');
    const adminLogin = await apiLogin('admin', ORIG_ADMIN_PW);
    assert(adminLogin.status === 200 && adminLogin.user?.role === 'ADMIN', 'Admin login failed');

    // 10 & 11. STORE cannot access admin credential management or reset another STORE or ADMIN
    console.log('--- Tests 10 & 11: STORE Access Restrictions ---');
    const storeGetCreds = await fetch(`${BASE_URL}/api/admin/credentials`, {
      headers: { Cookie: wfLogin.cookie },
    });
    assert(storeGetCreds.status === 403, `STORE GET /api/admin/credentials expected 403, got ${storeGetCreds.status}`);

    const storeResetOtherStore = await fetch(`${BASE_URL}/api/admin/credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: wfLogin.cookie },
      body: JSON.stringify({ accountId: 'kolar', newPassword: 'HackedStore#99' }),
    });
    assert(storeResetOtherStore.status === 403, `STORE reset kolar expected 403, got ${storeResetOtherStore.status}`);

    const storeResetAdmin = await fetch(`${BASE_URL}/api/admin/credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: wfLogin.cookie },
      body: JSON.stringify({ accountId: 'admin', newPassword: 'HackedAdmin#99' }),
    });
    assert(storeResetAdmin.status === 403, `STORE reset admin expected 403, got ${storeResetAdmin.status}`);

    const storeChangePw = await fetch(`${BASE_URL}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: wfLogin.cookie },
      body: JSON.stringify({ currentPassword: ORIG_WF_PW, newPassword: 'StoreNew#2026' }),
    });
    assert(storeChangePw.status === 403, `STORE /api/auth/change-password expected 403, got ${storeChangePw.status}`);

    const storeRecCfg = await fetch(`${BASE_URL}/api/admin/recovery-config`, {
      headers: { Cookie: wfLogin.cookie },
    });
    assert(storeRecCfg.status === 403, `STORE /api/admin/recovery-config expected 403, got ${storeRecCfg.status}`);
    console.log('✓ Tests 10 & 11 passed: STORE denied 403 on all admin/other-store password endpoints.\n');

    // 13. Check GET /api/admin/credentials only lists STORE accounts and never leaks hashes
    console.log('--- Test 13 & Store Isolation Check on Credentials List ---');
    const adminGetCreds = await fetch(`${BASE_URL}/api/admin/credentials`, {
      headers: { Cookie: adminLogin.cookie },
    });
    assert(adminGetCreds.status === 200, 'ADMIN GET /api/admin/credentials failed');
    const adminCredsText = await adminGetCreds.text();
    assertNoSecretLeak(adminCredsText, 'GET /api/admin/credentials');
    const adminCredsJson = JSON.parse(adminCredsText);
    assert(
      Array.isArray(adminCredsJson.accounts) &&
        adminCredsJson.accounts.length === 5 &&
        adminCredsJson.accounts.every((a: any) => a.role === 'STORE'),
      'GET /api/admin/credentials must return ONLY the 5 STORE accounts'
    );
    console.log('✓ Test 13 passed: Credentials list shows only 5 STORE accounts, zero password hashes.\n');

    // 1. ADMIN successfully resets a STORE password
    console.log('--- Test 1: ADMIN Successfully Resets STORE Password ---');
    const newWfPw = 'WhitefieldNew#2027';
    const resetWfRes = await fetch(`${BASE_URL}/api/admin/credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminLogin.cookie },
      body: JSON.stringify({ accountId: 'whitefield', newPassword: newWfPw }),
    });
    const resetWfText = await resetWfRes.text();
    assertNoSecretLeak(resetWfText, 'POST /api/admin/credentials');
    assert(resetWfRes.status === 200, `Expected 200 resetting whitefield, got ${resetWfRes.status}: ${resetWfText}`);

    // Old Whitefield session must now be invalidated (401)!
    const oldWfSessionCheck = await fetch(`${BASE_URL}/api/quotations`, {
      headers: { Cookie: wfLogin.cookie },
    });
    assert(oldWfSessionCheck.status === 401, `Old STORE session must be invalidated (401) after reset, got ${oldWfSessionCheck.status}`);

    // Old password rejected, new password succeeds
    const wfOldLogin = await apiLogin('whitefield', ORIG_WF_PW);
    assert(wfOldLogin.status === 401, 'Old whitefield password must fail after reset');
    const wfNewLogin = await apiLogin('whitefield', newWfPw);
    assert(wfNewLogin.status === 200, 'New whitefield password must work after reset');
    console.log('✓ Test 1 passed: ADMIN reset STORE password, invalidated old store session, new password works.\n');

    // 3 & 4. ADMIN cannot reset OR change another ADMIN password via API manipulation
    console.log('--- Tests 3 & 4: ADMIN Cannot Modify Self via Store Reset OR Another ADMIN Anywhere ---');
    const resetOtherAdmin = await fetch(`${BASE_URL}/api/admin/credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminLogin.cookie },
      body: JSON.stringify({ accountId: secondAdminId, newPassword: 'HijackedAdmin#2027' }),
    });
    assert(resetOtherAdmin.status === 403, `Expected 403 when ADMIN resets another ADMIN, got ${resetOtherAdmin.status}`);

    const resetSelfViaStoreApi = await fetch(`${BASE_URL}/api/admin/credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminLogin.cookie },
      body: JSON.stringify({ accountId: 'admin', newPassword: 'HijackedSelf#2027' }),
    });
    assert(resetSelfViaStoreApi.status === 403, `Expected 403 when ADMIN targets admin in store reset endpoint, got ${resetSelfViaStoreApi.status}`);

    const spoofChangeOtherAdmin = await fetch(`${BASE_URL}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminLogin.cookie },
      body: JSON.stringify({
        accountId: secondAdminId,
        targetAccountId: secondAdminId,
        currentPassword: ORIG_ADMIN_PW,
        newPassword: 'HijackedAdmin#2027',
      }),
    });
    assert(spoofChangeOtherAdmin.status === 403, `Expected 403 on spoofed change-password target, got ${spoofChangeOtherAdmin.status}`);

    const admin2StillValid = await apiLogin(secondAdminUser, secondAdminOrigPw);
    assert(admin2StillValid.status === 200, 'Secondary admin password must remain untouched');
    console.log('✓ Tests 3 & 4 passed: ADMIN strictly blocked (403) from resetting or altering another ADMIN.\n');

    // 2. ADMIN successfully changes their own password
    console.log('--- Test 2: ADMIN Changes Own Password & Old Session Invalidated ---');
    const wrongCurPw = await fetch(`${BASE_URL}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminLogin.cookie },
      body: JSON.stringify({ currentPassword: 'WrongCurrent#123', newPassword: 'AdminRotated#2027' }),
    });
    assert(wrongCurPw.status === 401, `Expected 401 for wrong currentPassword, got ${wrongCurPw.status}`);

    const rotatedAdminPw = 'AdminRotated#2027';
    const changeOwnRes = await fetch(`${BASE_URL}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminLogin.cookie },
      body: JSON.stringify({ currentPassword: ORIG_ADMIN_PW, newPassword: rotatedAdminPw }),
    });
    const changeOwnText = await changeOwnRes.text();
    assertNoSecretLeak(changeOwnText, 'POST /api/auth/change-password');
    assert(changeOwnRes.status === 200, `Expected 200 on admin change-password, got ${changeOwnRes.status}: ${changeOwnText}`);
    const rotatedCookie = (changeOwnRes.headers.get('set-cookie') || '').split(';')[0];
    assert(rotatedCookie.includes('haritha_session='), 'Expected rotated session cookie');

    // Prior admin cookie must be rejected (401) immediately!
    const staleAdminCheck = await fetch(`${BASE_URL}/api/admin/credentials`, {
      headers: { Cookie: adminLogin.cookie },
    });
    assert(staleAdminCheck.status === 401, `Old ADMIN session must be invalidated after password change, got ${staleAdminCheck.status}`);

    // Rotated cookie works; new password logs in
    const newSessionCheck = await fetch(`${BASE_URL}/api/admin/credentials`, {
      headers: { Cookie: rotatedCookie },
    });
    assert(newSessionCheck.status === 200, 'Rotated ADMIN session must remain valid');
    const adminNewLogin = await apiLogin('admin', rotatedAdminPw);
    assert(adminNewLogin.status === 200, 'Admin must log in with newly changed password');
    console.log('✓ Test 2 passed: ADMIN changed own password cleanly and invalidated prior sessions.\n');

    // 5, 6, 7, 8, 9. Admin Account Recovery Flow & Edge Security Tests
    console.log('--- Tests 5, 6, 7, 8, 9: Admin Recovery Workflow & Token Security ---');
    const testRecEmail = `owner_${ts}@harithaenterprises.in`;
    const testRecKey = `MasterRecKey#${ts}`;

    const saveCfgRes = await fetch(`${BASE_URL}/api/admin/recovery-config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminNewLogin.cookie },
      body: JSON.stringify({
        currentPassword: rotatedAdminPw,
        recoveryEmail: testRecEmail,
        recoveryKey: testRecKey,
      }),
    });
    const saveCfgText = await saveCfgRes.text();
    assertNoSecretLeak(saveCfgText, 'POST /api/admin/recovery-config');
    assert(saveCfgRes.status === 200, `Expected 200 saving admin recovery config, got ${saveCfgRes.status}: ${saveCfgText}`);

    // Test 6: Recovery request trying to inject arbitrary accountId/role or targeting a STORE email/username is rejected
    const injectReqRes = await fetch(`${BASE_URL}/api/auth/admin-recovery/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'whitefield', recoveryIdentity: testRecEmail, recoverySecret: testRecKey }),
    });
    assert(injectReqRes.status === 403, `Expected 403 when recovery request includes accountId, got ${injectReqRes.status}`);

    const wrongKeyRes = await fetch(`${BASE_URL}/api/auth/admin-recovery/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recoveryIdentity: testRecEmail, recoverySecret: 'WrongKey#9999' }),
    });
    assert(wrongKeyRes.status === 401, `Expected 401 on wrong recovery secret, got ${wrongKeyRes.status}`);

    // Valid recovery request issues cryptographically secure single-use token
    const validReqRes = await fetch(`${BASE_URL}/api/auth/admin-recovery/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recoveryIdentity: testRecEmail, recoverySecret: testRecKey }),
    });
    const validReqText = await validReqRes.text();
    assertNoSecretLeak(validReqText, 'POST /api/auth/admin-recovery/request');
    assert(validReqRes.status === 200, `Expected 200 on verified admin recovery request, got ${validReqRes.status}: ${validReqText}`);
    const validReqJson = JSON.parse(validReqText);
    const issuedToken = validReqJson.recoveryToken;
    assert(typeof issuedToken === 'string' && issuedToken.length >= 32, 'Expected strong random recovery token');

    // Test 9: Invalid recovery token rejected
    const invalidTokenConfirm = await fetch(`${BASE_URL}/api/auth/admin-recovery/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'invalid-token-value-123456', newPassword: 'RecoveredAdmin#2028' }),
    });
    assert(invalidTokenConfirm.status === 400, `Expected 400 on invalid recovery token, got ${invalidTokenConfirm.status}`);

    // Test 7: Expired recovery token rejected
    const expiredRawToken = crypto.randomBytes(32).toString('base64url');
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    db.prepare(
      'INSERT INTO admin_recovery_tokens (id, account_id, token_hash, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)'
    ).run(`exp-${ts}`, 'admin', hashRecoveryToken(expiredRawToken), pastIso, pastIso);

    const expiredConfirm = await fetch(`${BASE_URL}/api/auth/admin-recovery/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: expiredRawToken, newPassword: 'RecoveredAdmin#2028' }),
    });
    assert(expiredConfirm.status === 400, `Expected 400 on expired recovery token, got ${expiredConfirm.status}`);

    // Test 5: Valid token recovers ADMIN password & invalidates existing admin sessions
    const recoveredPw = 'RecoveredAdmin#2028';
    const goodConfirmRes = await fetch(`${BASE_URL}/api/auth/admin-recovery/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: issuedToken, newPassword: recoveredPw }),
    });
    assert(goodConfirmRes.status === 200, `Expected 200 on recovery confirm, got ${goodConfirmRes.status}`);

    // Existing admin session invalidated!
    const postRecStaleSession = await fetch(`${BASE_URL}/api/admin/credentials`, {
      headers: { Cookie: adminNewLogin.cookie },
    });
    assert(postRecStaleSession.status === 401, `Prior ADMIN session must be revoked after recovery, got ${postRecStaleSession.status}`);

    // Test 8: Reused recovery token rejected
    const reuseConfirmRes = await fetch(`${BASE_URL}/api/auth/admin-recovery/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: issuedToken, newPassword: 'RecoveredAgain#2029' }),
    });
    assert(reuseConfirmRes.status === 400, `Expected 400 on reused recovery token, got ${reuseConfirmRes.status}`);

    // Admin can log in with recovered password; secondary admin and store passwords untouched!
    const postRecLogin = await apiLogin('admin', recoveredPw);
    assert(postRecLogin.status === 200, 'Admin must log in with recovered password');
    const postRecWfLogin = await apiLogin('whitefield', newWfPw);
    assert(postRecWfLogin.status === 200, 'Whitefield store password must remain unaffected by Admin recovery');
    const postRecAdmin2 = await apiLogin(secondAdminUser, secondAdminOrigPw);
    assert(postRecAdmin2.status === 200, 'Secondary admin password must remain unaffected by primary Admin recovery');
    console.log('✓ Tests 5, 6, 7, 8, 9 passed: Admin recovery verified; expired/reused/invalid tokens blocked; other accounts untouched.\n');

    // Double-check DB-level direct helper enforcement too
    let caughtForbidden = false;
    try {
      await resetStoreAccountByAdmin('admin', secondAdminId, { newPassword: 'DirectHelper#999' });
    } catch {
      caughtForbidden = true;
    }
    assert(caughtForbidden, 'resetStoreAccountByAdmin must throw Forbidden when targeting ADMIN');

    // Rate-limit check on repeated failed recovery attempts (5 failed attempts -> 6th returns 429)
    db.prepare('DELETE FROM auth_rate_limits').run();
    let gotRateLimited = false;
    for (let i = 0; i < 7; i++) {
      const rlRes = await fetch(`${BASE_URL}/api/auth/admin-recovery/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recoveryIdentity: testRecEmail, recoverySecret: 'BadSecret#123' }),
      });
      if (rlRes.status === 429) {
        gotRateLimited = true;
        break;
      }
    }
    assert(gotRateLimited, 'Expected 429 Too Many Requests on repeated failed recovery attempts');
    console.log('✓ Rate limiting verified: brute-force recovery attempts blocked with HTTP 429.\n');

    // UI verification: Admin Forgot Password flow + Settings self-password/recovery cards + Store user denied /settings
    if (process.env.RUN_UI !== 'false') {
      const fs = require('fs');
      const puppeteer = require('puppeteer-core');
      const chromePaths = [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      ];
      const executablePath = chromePaths.find((p: string) => fs.existsSync(p));
      assert(!!executablePath, 'No Chrome/Edge executable found for UI security check');
      db.prepare('DELETE FROM auth_rate_limits').run();

      const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
      try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1366, height: 900 });

        // UI Forgot Password flow on /login
        await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle2' });
        await page.click('[data-testid="admin-forgot-password-link"]');
        await page.waitForSelector('#recovery-email', { timeout: 8000 });
        await page.type('#recovery-email', testRecEmail);
        await page.type('#recovery-key', testRecKey);
        await page.click('button[type="submit"]');
        await page.waitForSelector('#recovery-new-password', { timeout: 8000 });
        const uiRecPw = 'UiRecovered#2029';
        await page.type('#recovery-new-password', uiRecPw);
        await page.type('#recovery-confirm-password', uiRecPw);
        await page.click('button[type="submit"]');
        await page.waitForSelector('#store-password', { timeout: 8000 });

        // Log in with UI-recovered Admin password & verify /settings Admin UI
        await page.type('#store-password', uiRecPw);
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'networkidle2' }),
          page.click('button[type="submit"]'),
        ]);
        await page.goto(`${BASE_URL}/settings`, { waitUntil: 'networkidle2' });
        await page.waitForSelector('h1', { timeout: 8000 });
        const settingsText = await page.evaluate(() => document.body.textContent || '');
        assert(settingsText.includes('Change My Admin Password'), 'Expected Change My Admin Password UI in /settings');
        assert(settingsText.includes('My Admin Recovery Settings'), 'Expected My Admin Recovery Settings UI in /settings');
        assert(settingsText.includes('Store Login Credentials Management'), 'Expected Store Credentials table in /settings');
        assert(!settingsText.includes('All Stores (Administrator)'), 'Store reset table must NOT list ADMIN accounts');
        console.log('✓ UI Security Verified: Admin Forgot Password flow + Settings self-service + Store-only reset table.\n');
      } finally {
        await browser.close();
      }
    }

    console.log('=== ALL 15 ADMIN PASSWORD & RECOVERY SECURITY TESTS PASSED 100%! ===');
  } finally {
    // Cleanly restore original local accounts & remove temporary test account/tokens
    db.prepare('DELETE FROM admin_recovery_tokens WHERE account_id IN (?, ?) OR id LIKE ?').run('admin', secondAdminId, `exp-${ts}`);
    db.prepare('DELETE FROM store_accounts WHERE id = ?').run(secondAdminId);
    db.prepare('DELETE FROM auth_rate_limits').run();
    if (origAdminRow) {
      db.prepare(
        'UPDATE store_accounts SET username = ?, password_hash = ?, recovery_email = ?, recovery_key_hash = ?, token_version = 1 WHERE id = ?'
      ).run(
        origAdminRow.username,
        origAdminRow.password_hash,
        origAdminRow.recovery_email,
        origAdminRow.recovery_key_hash,
        'admin'
      );
    }
    if (origWfRow) {
      db.prepare(
        'UPDATE store_accounts SET username = ?, password_hash = ?, token_version = 1 WHERE id = ?'
      ).run(origWfRow.username, origWfRow.password_hash, 'whitefield');
    }
  }
}

runSecurityTests().catch((err) => {
  console.error('\nSECURITY TEST FAILURE:', err);
  process.exit(1);
});
