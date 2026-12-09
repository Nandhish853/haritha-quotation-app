import path from 'path';
import crypto, { randomUUID } from 'crypto';
import {
  ADMIN_PERMISSION_OPTIONS,
  AuditLogEntry,
  AuthUser,
  DealershipSettings,
  HARITHA_STORES,
  OfficialProduct,
  QUOTATION_STATUS_OPTIONS,
  Quotation,
  QuotationItem,
  QuotationStatus,
  SalesPerson,
  StoreAccountPublic,
  StoreId,
  StoreInfo,
  UserRole,
  resolveCanonicalStore,
} from '../types';
import {
  getBootstrapAccountPassword,
  hashPassword,
  hashRecoveryToken,
  timingSafeStringEqual,
  validatePasswordStrength,
  verifyPassword,
} from '../auth/password';
import {
  DbExecutor,
  ensureDbReady,
  getRawSqliteDb,
  isPostgresMode,
  registerSchemaInitializer,
  withTransaction,
} from './adapter';

export { isPostgresMode, getPostgresConnectionString } from './adapter';

export function normalizeQuotationStatus(raw?: string | null): QuotationStatus {
  const trimmed = (raw || '').trim();
  if ((QUOTATION_STATUS_OPTIONS as readonly string[]).includes(trimmed)) {
    return trimmed as QuotationStatus;
  }
  return 'New Quotation Shared';
}

const DEFAULT_NOTES = [
  'Goods once sold will not be taken back or exchanged.',
  'Our responsibility ceases with the delivery of the product.',
  "100% Payment should be made in the name of HARITHA ENTERPRISES by payer's a/c cheque / DD, Also NEFT & online Transfer can be done directly to our current acc",
  'Delivery of the products will be given to ground floor only.',
  'For buildings where the service lift / escalator is not available and manual lifting is required labour charges of Rs 250/- per floor per appliances after ground floor shall be paid by the customer.',
  'Prices may vary from time to time , subjected to billing date .',
  'Subjected to Bangalore jurisdiction',
  'Transportation Extra',
  'Quotation valid for 7days only',
  'This quotation is auto-generated through our website. In case of any technical errors or discrepancies, kindly report them to the store. We regret the inconvenience and appreciate your understanding',
];

function wrapRawSqlite(rawDb: any): DbExecutor {
  return {
    dialect: 'sqlite',
    async queryOne<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
      return rawDb.prepare(sql).get(...params) as T | undefined;
    },
    async queryAll<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      return rawDb.prepare(sql).all(...params) as T[];
    },
    async execute(sql: string, params: any[] = []): Promise<{ changes: number }> {
      const info = rawDb.prepare(sql).run(...params);
      return { changes: info.changes || 0 };
    },
    async execRaw(sql: string): Promise<void> {
      rawDb.exec(sql);
    },
  };
}

let sqliteSchemaSynced = false;

/**
 * Synchronous escape hatch for local SQLite test scripts only (not supported when DATABASE_URL points to Postgres).
 */
export function getDb(): any {
  if (isPostgresMode()) {
    throw new Error('getDb() synchronous SQLite handle is unavailable when PostgreSQL mode is active.');
  }
  const raw = getRawSqliteDb();
  if (!sqliteSchemaSynced) {
    initSchemaSqliteSync(raw);
    sqliteSchemaSynced = true;
  }
  return raw;
}

function initSchemaSqliteSync(database: any): void {
  const defaultNotesJson = JSON.stringify(DEFAULT_NOTES);

  database.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT NOT NULL DEFAULT 'HARITHA ENTERPRISES',
      tagline TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      gst_number TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT 'IDFC FIRST',
      account_name TEXT NOT NULL DEFAULT 'HARITHA ENTERPRISES',
      account_number TEXT NOT NULL DEFAULT '10240352737',
      ifsc_code TEXT NOT NULL DEFAULT 'IDFB0080153',
      swift_code TEXT NOT NULL DEFAULT 'IDFBINBBMUM',
      branch TEXT NOT NULL DEFAULT 'Whitefield Branch',
      upi_id TEXT NOT NULL DEFAULT '',
      quotation_prefix TEXT NOT NULL DEFAULT 'HE-2026-',
      next_sequence INTEGER NOT NULL DEFAULT 1,
      default_discount REAL NOT NULL DEFAULT 25,
      default_notes TEXT NOT NULL,
      default_payment_terms TEXT NOT NULL DEFAULT "100% Payment should be made in the name of HARITHA ENTERPRISES by payer's a/c cheque / DD, Also NEFT & online Transfer can be done directly to our current acc"
    );
  `);

  try { database.exec("ALTER TABLE settings ADD COLUMN account_name TEXT DEFAULT 'HARITHA ENTERPRISES';"); } catch {}
  try { database.exec("ALTER TABLE settings ADD COLUMN swift_code TEXT DEFAULT 'IDFBINBBMUM';"); } catch {}

  const existingSettings = database.prepare('SELECT id FROM settings WHERE id = 1').get();
  if (!existingSettings) {
    database
      .prepare(
        `INSERT INTO settings (
          id, company_name, tagline, address, phone, email, gst_number,
          bank_name, account_name, account_number, ifsc_code, swift_code, branch, upi_id,
          default_notes
        ) VALUES (1, 'HARITHA ENTERPRISES', '', '', '', '', '', 'IDFC FIRST', 'HARITHA ENTERPRISES', '10240352737', 'IDFB0080153', 'IDFBINBBMUM', 'Whitefield Branch', '', ?)`
      )
      .run(defaultNotesJson);
  }

  database.exec(`
    CREATE TABLE IF NOT EXISTS product_cache (
      model TEXT PRIMARY KEY,
      brand TEXT NOT NULL,
      category TEXT NOT NULL,
      product_name TEXT NOT NULL,
      description TEXT,
      specifications TEXT,
      mrp REAL,
      image_url TEXT,
      all_images TEXT,
      official_url TEXT,
      source TEXT,
      last_updated TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quotations (
      id TEXT PRIMARY KEY,
      quotation_number TEXT NOT NULL UNIQUE,
      quotation_date TEXT NOT NULL,
      store TEXT NOT NULL DEFAULT 'Whitefield',
      sales_person_name TEXT NOT NULL DEFAULT '',
      quotation_created_by TEXT NOT NULL DEFAULT '',
      reference_architect_name TEXT NOT NULL DEFAULT '',
      next_follow_up_date TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      customer_email TEXT,
      customer_address TEXT,
      total_qty INTEGER NOT NULL DEFAULT 0,
      total_mrp REAL NOT NULL DEFAULT 0,
      total_discount REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      notes TEXT,
      bank_details TEXT,
      company_info TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'New Quotation Shared'
    );
  `);

  try { database.exec("ALTER TABLE quotations ADD COLUMN store TEXT DEFAULT '';"); } catch {}
  try { database.exec('ALTER TABLE quotations ADD COLUMN store_id TEXT;'); } catch {}
  try { database.exec('ALTER TABLE quotations ADD COLUMN needs_store_review INTEGER NOT NULL DEFAULT 0;'); } catch {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN sales_person_name TEXT DEFAULT '';"); } catch {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN quotation_created_by TEXT DEFAULT '';"); } catch {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN reference_architect_name TEXT DEFAULT '';"); } catch {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN next_follow_up_date TEXT DEFAULT '';"); } catch {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN status TEXT NOT NULL DEFAULT 'New Quotation Shared';"); } catch {}

  database.exec(`
    CREATE TABLE IF NOT EXISTS quotation_items (
      id TEXT PRIMARY KEY,
      quotation_id TEXT NOT NULL,
      sl_no INTEGER NOT NULL,
      brand TEXT NOT NULL,
      category TEXT NOT NULL,
      model TEXT NOT NULL,
      product_name TEXT NOT NULL,
      image_url TEXT,
      specifications TEXT,
      qty INTEGER NOT NULL DEFAULT 1,
      mrp REAL NOT NULL DEFAULT 0,
      discount_type TEXT NOT NULL DEFAULT 'PERCENTAGE',
      discount_value REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      best_price REAL NOT NULL DEFAULT 0,
      total_price REAL NOT NULL DEFAULT 0,
      is_manual_override INTEGER NOT NULL DEFAULT 0,
      official_url TEXT,
      is_manual_entry INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (quotation_id) REFERENCES quotations (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS store_accounts (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('STORE', 'ADMIN', 'SUPER_ADMIN')),
      store_id TEXT,
      store_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 1,
      recovery_email TEXT,
      recovery_key_hash TEXT,
      full_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      store_scope TEXT NOT NULL DEFAULT 'ALL',
      permissions TEXT NOT NULL DEFAULT '[]',
      created_by TEXT,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stores (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_store_assignments (
      admin_id TEXT NOT NULL,
      store_id TEXT NOT NULL,
      assigned_by TEXT,
      created_at TEXT NOT NULL,
      PRIMARY KEY (admin_id, store_id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_recovery_tokens (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES store_accounts (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auth_rate_limits (
      rate_key TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 0,
      window_start TEXT NOT NULL,
      blocked_until TEXT
    );

    CREATE TABLE IF NOT EXISTS sales_persons (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE(store_id, name)
    );

    CREATE INDEX IF NOT EXISTS idx_quotations_store_id ON quotations(store_id);
    CREATE INDEX IF NOT EXISTS idx_sales_persons_store_id ON sales_persons(store_id);
    CREATE INDEX IF NOT EXISTS idx_admin_store_assignments_admin_id ON admin_store_assignments(admin_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON audit_logs(actor_id);
  `);

  runSafeMigrationsSqliteSync(database);
}

async function initSchemaPostgres(exec: DbExecutor): Promise<void> {
  const defaultNotesJson = JSON.stringify(DEFAULT_NOTES);

  await exec.execRaw(`
    CREATE TABLE IF NOT EXISTS stores (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT NOT NULL DEFAULT 'HARITHA ENTERPRISES',
      tagline TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      gst_number TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT 'IDFC FIRST',
      account_name TEXT NOT NULL DEFAULT 'HARITHA ENTERPRISES',
      account_number TEXT NOT NULL DEFAULT '10240352737',
      ifsc_code TEXT NOT NULL DEFAULT 'IDFB0080153',
      swift_code TEXT NOT NULL DEFAULT 'IDFBINBBMUM',
      branch TEXT NOT NULL DEFAULT 'Whitefield Branch',
      upi_id TEXT NOT NULL DEFAULT '',
      quotation_prefix TEXT NOT NULL DEFAULT 'HE-2026-',
      next_sequence INTEGER NOT NULL DEFAULT 1,
      default_discount DOUBLE PRECISION NOT NULL DEFAULT 25,
      default_notes TEXT NOT NULL,
      default_payment_terms TEXT NOT NULL DEFAULT '100% Payment should be made in the name of HARITHA ENTERPRISES by payer''s a/c cheque / DD, Also NEFT & online Transfer can be done directly to our current acc'
    );

    CREATE TABLE IF NOT EXISTS product_cache (
      model TEXT PRIMARY KEY,
      brand TEXT NOT NULL,
      category TEXT NOT NULL,
      product_name TEXT NOT NULL,
      description TEXT,
      specifications TEXT,
      mrp DOUBLE PRECISION,
      image_url TEXT,
      all_images TEXT,
      official_url TEXT,
      source TEXT,
      last_updated TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quotations (
      id TEXT PRIMARY KEY,
      quotation_number TEXT NOT NULL UNIQUE,
      quotation_date TEXT NOT NULL,
      store TEXT NOT NULL DEFAULT 'Whitefield',
      store_id TEXT REFERENCES stores(id),
      needs_store_review INTEGER NOT NULL DEFAULT 0,
      sales_person_name TEXT NOT NULL DEFAULT '',
      quotation_created_by TEXT NOT NULL DEFAULT '',
      reference_architect_name TEXT NOT NULL DEFAULT '',
      next_follow_up_date TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      customer_email TEXT,
      customer_address TEXT,
      total_qty INTEGER NOT NULL DEFAULT 0,
      total_mrp DOUBLE PRECISION NOT NULL DEFAULT 0,
      total_discount DOUBLE PRECISION NOT NULL DEFAULT 0,
      grand_total DOUBLE PRECISION NOT NULL DEFAULT 0,
      notes TEXT,
      bank_details TEXT,
      company_info TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'New Quotation Shared'
    );

    CREATE TABLE IF NOT EXISTS quotation_items (
      id TEXT PRIMARY KEY,
      quotation_id TEXT NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
      sl_no INTEGER NOT NULL,
      brand TEXT NOT NULL,
      category TEXT NOT NULL,
      model TEXT NOT NULL,
      product_name TEXT NOT NULL,
      image_url TEXT,
      specifications TEXT,
      qty INTEGER NOT NULL DEFAULT 1,
      mrp DOUBLE PRECISION NOT NULL DEFAULT 0,
      discount_type TEXT NOT NULL DEFAULT 'PERCENTAGE',
      discount_value DOUBLE PRECISION NOT NULL DEFAULT 0,
      discount_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      best_price DOUBLE PRECISION NOT NULL DEFAULT 0,
      total_price DOUBLE PRECISION NOT NULL DEFAULT 0,
      is_manual_override INTEGER NOT NULL DEFAULT 0,
      official_url TEXT,
      is_manual_entry INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS store_accounts (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('STORE', 'ADMIN', 'SUPER_ADMIN')),
      store_id TEXT REFERENCES stores(id),
      store_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 1,
      recovery_email TEXT,
      recovery_key_hash TEXT,
      full_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      store_scope TEXT NOT NULL DEFAULT 'ALL',
      permissions TEXT NOT NULL DEFAULT '[]',
      created_by TEXT,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_store_assignments (
      admin_id TEXT NOT NULL REFERENCES store_accounts(id) ON DELETE CASCADE,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      assigned_by TEXT,
      created_at TEXT NOT NULL,
      PRIMARY KEY (admin_id, store_id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_recovery_tokens (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES store_accounts(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_rate_limits (
      rate_key TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 0,
      window_start TEXT NOT NULL,
      blocked_until TEXT
    );

    CREATE TABLE IF NOT EXISTS sales_persons (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL REFERENCES stores(id),
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE(store_id, name)
    );

    CREATE INDEX IF NOT EXISTS idx_quotations_store_id ON quotations(store_id);
    CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation_id ON quotation_items(quotation_id);
    CREATE INDEX IF NOT EXISTS idx_sales_persons_store_id ON sales_persons(store_id);
    CREATE INDEX IF NOT EXISTS idx_admin_store_assignments_admin_id ON admin_store_assignments(admin_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON audit_logs(actor_id);
  `);

  // Seed default settings row if absent
  await exec.execute(
    `INSERT INTO settings (
      id, company_name, tagline, address, phone, email, gst_number,
      bank_name, account_name, account_number, ifsc_code, swift_code, branch, upi_id, default_notes
    ) VALUES (1, 'HARITHA ENTERPRISES', '', '', '', '', '', 'IDFC FIRST', 'HARITHA ENTERPRISES', '10240352737', 'IDFB0080153', 'IDFBINBBMUM', 'Whitefield Branch', '', ?)
    ON CONFLICT (id) DO NOTHING`,
    [defaultNotesJson]
  );

  await runCommonSeedAndMigrations(exec);
}

registerSchemaInitializer(async (exec: DbExecutor) => {
  if (exec.dialect === 'postgres') {
    await initSchemaPostgres(exec);
  } else {
    initSchemaSqliteSync(getRawSqliteDb());
    sqliteSchemaSynced = true;
  }
});

// ---------------- Store Lookup Helper ----------------

export async function resolveStoreInput(
  rawStore?: string | null
): Promise<(StoreInfo & { isActive: boolean }) | null> {
  const exec = await ensureDbReady();
  return resolveDbStore(exec, rawStore);
}

export async function resolveDbStore(
  exec: DbExecutor,
  rawStore?: string | null
): Promise<(StoreInfo & { isActive: boolean }) | null> {
  const input = (rawStore || '').trim();
  if (!input) return null;

  const directRow = await exec.queryOne<any>(
    'SELECT * FROM stores WHERE LOWER(id) = LOWER(?) OR LOWER(name) = LOWER(?)',
    [input, input]
  );
  if (directRow) {
    return {
      id: directRow.id,
      name: directRow.name,
      address: directRow.address || '',
      phone: directRow.phone || '',
      email: directRow.email || '',
      isActive: directRow.is_active === 1,
      createdBy: directRow.created_by || null,
      createdAt: directRow.created_at,
      updatedAt: directRow.updated_at,
    };
  }

  const canonical = resolveCanonicalStore(input);
  if (canonical) {
    const canonicalRow = await exec.queryOne<any>('SELECT * FROM stores WHERE id = ?', [canonical.id]);
    if (canonicalRow) {
      return {
        id: canonicalRow.id,
        name: canonicalRow.name,
        address: canonicalRow.address || '',
        phone: canonicalRow.phone || '',
        email: canonicalRow.email || '',
        isActive: canonicalRow.is_active === 1,
        createdBy: canonicalRow.created_by || null,
        createdAt: canonicalRow.created_at,
        updatedAt: canonicalRow.updated_at,
      };
    }
    return { ...canonical, isActive: true };
  }

  return null;
}

async function runCommonSeedAndMigrations(exec: DbExecutor): Promise<void> {
  const now = new Date().toISOString();

  for (const s of HARITHA_STORES) {
    await exec.execute(
      `INSERT INTO stores (id, name, address, phone, email, is_active, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, 'system', ?, ?)
       ON CONFLICT (id) DO NOTHING`,
      [s.id, s.name, s.address || '', s.phone || '', s.email || '', now, now]
    );
  }

  // Migrate quotations to canonical store_ids if unmapped
  const rows = await exec.queryAll<{
    id: string;
    store: string | null;
    store_id: string | null;
    needs_store_review: number | null;
  }>('SELECT id, store, store_id, needs_store_review FROM quotations');

  for (const row of rows) {
    const resolved = await resolveDbStore(exec, row.store_id || row.store);
    if (resolved) {
      if (
        row.store_id !== resolved.id ||
        row.store !== resolved.name ||
        row.needs_store_review !== 0
      ) {
        await exec.execute(
          'UPDATE quotations SET store_id = ?, store = ?, needs_store_review = 0 WHERE id = ?',
          [resolved.id, resolved.name, row.id]
        );
      }
    } else if (row.store_id !== null || row.needs_store_review !== 1) {
      await exec.execute(
        'UPDATE quotations SET store_id = NULL, store = ?, needs_store_review = 1 WHERE id = ?',
        [row.store || '', row.id]
      );
    }
  }

  // Seed super_admin, primary admin, and 5 store accounts if missing
  const envSuperUsername =
    (process.env.HARITHA_SUPER_ADMIN_USERNAME || 'superadmin').trim().toLowerCase() || 'superadmin';
  const envSuperRecoveryEmail =
    (process.env.HARITHA_SUPER_ADMIN_RECOVERY_EMAIL || '').trim().toLowerCase() || null;

  const anySuper = await exec.queryOne<{ id: string; recovery_email?: string | null }>(
    "SELECT id, recovery_email FROM store_accounts WHERE role = 'SUPER_ADMIN' LIMIT 1"
  );
  const superById = await exec.queryOne('SELECT id FROM store_accounts WHERE id = ?', ['super_admin']);
  const superByUser = await exec.queryOne('SELECT id FROM store_accounts WHERE LOWER(username) = LOWER(?)', [
    envSuperUsername,
  ]);

  if (!anySuper && !superById && !superByUser) {
    await exec.execute(
      `INSERT INTO store_accounts (
        id, username, role, store_id, store_name, password_hash, is_active, token_version,
        recovery_email, full_name, email, store_scope, permissions, created_by, created_at, updated_at
      ) VALUES (?, ?, 'SUPER_ADMIN', NULL, ?, ?, 1, 1, ?, 'Super Administrator', ?, 'ALL', ?, 'system', ?, ?)
      ON CONFLICT (id) DO NOTHING`,
      [
        'super_admin',
        envSuperUsername,
        'Enterprise Super Administrator',
        hashPassword(getBootstrapAccountPassword('super_admin')),
        envSuperRecoveryEmail,
        envSuperRecoveryEmail || '',
        JSON.stringify([...ADMIN_PERMISSION_OPTIONS]),
        now,
        now,
      ]
    );
  } else if (anySuper && envSuperRecoveryEmail && !anySuper.recovery_email) {
    await exec.execute('UPDATE store_accounts SET recovery_email = ? WHERE id = ?', [
      envSuperRecoveryEmail,
      anySuper.id,
    ]);
  }

  const envRecoveryEmail = (process.env.HARITHA_ADMIN_RECOVERY_EMAIL || '').trim().toLowerCase() || null;
  const existingAdmin = await exec.queryOne<{ id: string; recovery_email?: string | null }>(
    'SELECT id, recovery_email FROM store_accounts WHERE id = ?',
    ['admin']
  );

  if (!existingAdmin) {
    await exec.execute(
      `INSERT INTO store_accounts (
        id, username, role, store_id, store_name, password_hash, is_active, token_version,
        recovery_email, full_name, email, store_scope, permissions, created_by, created_at, updated_at
      ) VALUES ('admin', 'admin', 'ADMIN', NULL, 'All Stores (Administrator)', ?, 1, 1, ?, 'Primary Administrator', ?, 'ALL', ?, 'system', ?, ?)
      ON CONFLICT (id) DO NOTHING`,
      [
        hashPassword(getBootstrapAccountPassword('admin')),
        envRecoveryEmail,
        envRecoveryEmail || '',
        JSON.stringify([...ADMIN_PERMISSION_OPTIONS]),
        now,
        now,
      ]
    );
  } else {
    if (envRecoveryEmail && !existingAdmin.recovery_email) {
      await exec.execute('UPDATE store_accounts SET recovery_email = ? WHERE id = ?', [
        envRecoveryEmail,
        'admin',
      ]);
    }
    await exec.execute(
      "UPDATE store_accounts SET permissions = ? WHERE id = 'admin' AND (permissions IS NULL OR permissions = '[]')",
      [JSON.stringify([...ADMIN_PERMISSION_OPTIONS])]
    );
  }

  for (const s of HARITHA_STORES) {
    const existingStoreAcc = await exec.queryOne('SELECT id FROM store_accounts WHERE id = ?', [s.id]);
    if (!existingStoreAcc) {
      await exec.execute(
        `INSERT INTO store_accounts (
          id, username, role, store_id, store_name, password_hash, is_active, token_version,
          recovery_email, full_name, email, store_scope, permissions, created_by, created_at, updated_at
        ) VALUES (?, ?, 'STORE', ?, ?, ?, 1, 1, NULL, ?, '', 'ASSIGNED', '[]', 'system', ?, ?)
        ON CONFLICT (id) DO NOTHING`,
        [s.id, s.id, s.id, s.name, hashPassword(getBootstrapAccountPassword(s.id)), s.name, now, now]
      );
    }
  }

  // Sales persons migration & starter defaults
  const existingSpRows = await exec.queryAll<{ store_id: string; name: string }>(
    'SELECT store_id, name FROM sales_persons'
  );
  const existingSpKeys = new Set<string>(
    existingSpRows.map((sp) => `${sp.store_id}::${sp.name.trim().toLowerCase()}`)
  );

  const historicalSps = await exec.queryAll<{ store_id: string; sp_name: string }>(`
    SELECT DISTINCT store_id, TRIM(sales_person_name) as sp_name
    FROM quotations
    WHERE store_id IS NOT NULL
      AND needs_store_review = 0
      AND sales_person_name IS NOT NULL
      AND TRIM(sales_person_name) != ''
  `);

  for (const h of historicalSps) {
    const store = await resolveDbStore(exec, h.store_id);
    if (!store) continue;
    const cleanName = h.sp_name.trim();
    const key = `${store.id}::${cleanName.toLowerCase()}`;
    if (!existingSpKeys.has(key)) {
      existingSpKeys.add(key);
      await exec.execute(
        'INSERT INTO sales_persons (id, store_id, name, is_active, created_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT (store_id, name) DO NOTHING',
        [randomUUID(), store.id, cleanName, now]
      );
    }
  }

  const starterSalesPersons: Record<string, string[]> = {
    whitefield: ['Nandish', 'Ravi'],
    battarahalli: ['Kiran Kumar', 'Praveen B'],
    basavanagudi: ['Raghavendra M', 'Deepak S'],
    hoskote: ['Mahesh G', 'Venkatesh R'],
    kolar: ['Santosh K', 'Harish N'],
  };

  for (const s of HARITHA_STORES) {
    const countRow = await exec.queryOne<{ cnt: number | string }>(
      'SELECT COUNT(*) as cnt FROM sales_persons WHERE store_id = ? AND is_active = 1',
      [s.id]
    );
    if (Number(countRow?.cnt || 0) === 0) {
      for (const spName of starterSalesPersons[s.id] || []) {
        const key = `${s.id}::${spName.toLowerCase()}`;
        if (!existingSpKeys.has(key)) {
          existingSpKeys.add(key);
          await exec.execute(
            'INSERT INTO sales_persons (id, store_id, name, is_active, created_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT (store_id, name) DO NOTHING',
            [randomUUID(), s.id, spName, now]
          );
        }
      }
    }
  }
}

function runSafeMigrationsSqliteSync(database: any): void {
  const now = new Date().toISOString();

  database.exec(`
    CREATE TABLE IF NOT EXISTS stores (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_store_assignments (
      admin_id TEXT NOT NULL,
      store_id TEXT NOT NULL,
      assigned_by TEXT,
      created_at TEXT NOT NULL,
      PRIMARY KEY (admin_id, store_id)
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
  `);

  try { database.exec('ALTER TABLE store_accounts ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;'); } catch {}
  try { database.exec('ALTER TABLE store_accounts ADD COLUMN recovery_email TEXT;'); } catch {}
  try { database.exec('ALTER TABLE store_accounts ADD COLUMN recovery_key_hash TEXT;'); } catch {}

  const tableDef = database
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'store_accounts'")
    .get() as { sql?: string } | undefined;

  if (tableDef?.sql && !tableDef.sql.includes("'SUPER_ADMIN'")) {
    database.pragma('foreign_keys = OFF');
    const rebuildTx = database.transaction(() => {
      database.exec(`
        CREATE TABLE store_accounts_new (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          role TEXT NOT NULL CHECK (role IN ('STORE', 'ADMIN', 'SUPER_ADMIN')),
          store_id TEXT,
          store_name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          is_active INTEGER NOT NULL DEFAULT 1,
          token_version INTEGER NOT NULL DEFAULT 1,
          recovery_email TEXT,
          recovery_key_hash TEXT,
          full_name TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          store_scope TEXT NOT NULL DEFAULT 'ALL',
          permissions TEXT NOT NULL DEFAULT '[]',
          created_by TEXT,
          last_login_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      database.exec(`
        INSERT INTO store_accounts_new (
          id, username, role, store_id, store_name, password_hash, is_active,
          token_version, recovery_email, recovery_key_hash, created_at, updated_at
        )
        SELECT
          id, username, role, store_id, store_name, password_hash, is_active,
          COALESCE(token_version, 1), recovery_email, recovery_key_hash, created_at, updated_at
        FROM store_accounts;
      `);
      database.exec('DROP TABLE store_accounts;');
      database.exec('ALTER TABLE store_accounts_new RENAME TO store_accounts;');
    });
    rebuildTx();
    database.pragma('foreign_keys = ON');
  }

  try { database.exec("ALTER TABLE store_accounts ADD COLUMN full_name TEXT NOT NULL DEFAULT '';"); } catch {}
  try { database.exec("ALTER TABLE store_accounts ADD COLUMN email TEXT NOT NULL DEFAULT '';"); } catch {}
  try { database.exec("ALTER TABLE store_accounts ADD COLUMN store_scope TEXT NOT NULL DEFAULT 'ALL';"); } catch {}
  try { database.exec("ALTER TABLE store_accounts ADD COLUMN permissions TEXT NOT NULL DEFAULT '[]';"); } catch {}
  try { database.exec('ALTER TABLE store_accounts ADD COLUMN created_by TEXT;'); } catch {}
  try { database.exec('ALTER TABLE store_accounts ADD COLUMN last_login_at TEXT;'); } catch {}
  try { database.exec("ALTER TABLE sales_persons ADD COLUMN phone TEXT NOT NULL DEFAULT '';"); } catch {}
  try { database.exec("ALTER TABLE sales_persons ADD COLUMN email TEXT NOT NULL DEFAULT '';"); } catch {}

  const resolveSync = (raw?: string | null) => {
    const input = (raw || '').trim();
    if (!input) return null;
    const direct = database
      .prepare('SELECT id, name FROM stores WHERE LOWER(id) = LOWER(?) OR LOWER(name) = LOWER(?)')
      .get(input, input) as { id: string; name: string } | undefined;
    if (direct) return direct;
    return resolveCanonicalStore(input);
  };

  const migrationTx = database.transaction(() => {
    const insertStoreStmt = database.prepare(`
      INSERT OR IGNORE INTO stores (id, name, address, phone, email, is_active, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, 'system', ?, ?)
    `);
    for (const s of HARITHA_STORES) {
      insertStoreStmt.run(s.id, s.name, s.address || '', s.phone || '', s.email || '', now, now);
    }

    const rows = database
      .prepare('SELECT id, store, store_id, needs_store_review FROM quotations')
      .all() as Array<{ id: string; store: string | null; store_id: string | null; needs_store_review: number | null }>;
    const updateStoreStmt = database.prepare(
      'UPDATE quotations SET store_id = ?, store = ?, needs_store_review = ? WHERE id = ?'
    );
    for (const row of rows) {
      const resolved = resolveSync(row.store_id || row.store);
      if (resolved) {
        if (row.store_id !== resolved.id || row.store !== resolved.name || row.needs_store_review !== 0) {
          updateStoreStmt.run(resolved.id, resolved.name, 0, row.id);
        }
      } else if (row.store_id !== null || row.needs_store_review !== 1) {
        updateStoreStmt.run(null, row.store || '', 1, row.id);
      }
    }

    const accountExists = database.prepare('SELECT id, recovery_email FROM store_accounts WHERE id = ?');
    const usernameExists = database.prepare('SELECT id FROM store_accounts WHERE LOWER(username) = LOWER(?)');
    const insertAccount = database.prepare(`
      INSERT INTO store_accounts (
        id, username, role, store_id, store_name, password_hash, is_active, token_version,
        recovery_email, full_name, email, store_scope, permissions, created_by, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const envSuperUsername =
      (process.env.HARITHA_SUPER_ADMIN_USERNAME || 'superadmin').trim().toLowerCase() || 'superadmin';
    const envSuperRecoveryEmail =
      (process.env.HARITHA_SUPER_ADMIN_RECOVERY_EMAIL || '').trim().toLowerCase() || null;
    const anySuperExists = database
      .prepare("SELECT id, recovery_email FROM store_accounts WHERE role = 'SUPER_ADMIN' LIMIT 1")
      .get() as { id: string; recovery_email?: string | null } | undefined;

    if (!anySuperExists && !accountExists.get('super_admin') && !usernameExists.get(envSuperUsername)) {
      insertAccount.run(
        'super_admin',
        envSuperUsername,
        'SUPER_ADMIN',
        null,
        'Enterprise Super Administrator',
        hashPassword(getBootstrapAccountPassword('super_admin')),
        envSuperRecoveryEmail,
        'Super Administrator',
        envSuperRecoveryEmail || '',
        'ALL',
        JSON.stringify([...ADMIN_PERMISSION_OPTIONS]),
        'system',
        now,
        now
      );
    } else if (anySuperExists && envSuperRecoveryEmail && !anySuperExists.recovery_email) {
      database.prepare('UPDATE store_accounts SET recovery_email = ? WHERE id = ?').run(envSuperRecoveryEmail, anySuperExists.id);
    }

    const envRecoveryEmail = (process.env.HARITHA_ADMIN_RECOVERY_EMAIL || '').trim().toLowerCase() || null;
    const existingAdmin = accountExists.get('admin') as { id: string; recovery_email?: string | null } | undefined;
    if (!existingAdmin) {
      insertAccount.run(
        'admin',
        'admin',
        'ADMIN',
        null,
        'All Stores (Administrator)',
        hashPassword(getBootstrapAccountPassword('admin')),
        envRecoveryEmail,
        'Primary Administrator',
        envRecoveryEmail || '',
        'ALL',
        JSON.stringify([...ADMIN_PERMISSION_OPTIONS]),
        'system',
        now,
        now
      );
    } else {
      if (envRecoveryEmail && !existingAdmin.recovery_email) {
        database.prepare('UPDATE store_accounts SET recovery_email = ? WHERE id = ?').run(envRecoveryEmail, 'admin');
      }
      database
        .prepare("UPDATE store_accounts SET permissions = ? WHERE id = 'admin' AND (permissions IS NULL OR permissions = '[]')")
        .run(JSON.stringify([...ADMIN_PERMISSION_OPTIONS]));
    }

    for (const s of HARITHA_STORES) {
      if (!accountExists.get(s.id)) {
        insertAccount.run(
          s.id,
          s.id,
          'STORE',
          s.id,
          s.name,
          hashPassword(getBootstrapAccountPassword(s.id)),
          null,
          s.name,
          '',
          'ASSIGNED',
          '[]',
          'system',
          now,
          now
        );
      }
    }

    const existingSpRows = database.prepare('SELECT store_id, name FROM sales_persons').all() as Array<{ store_id: string; name: string }>;
    const existingSpKeys = new Set<string>(existingSpRows.map((sp) => `${sp.store_id}::${sp.name.trim().toLowerCase()}`));
    const historicalSps = database
      .prepare(`
        SELECT DISTINCT store_id, TRIM(sales_person_name) as sp_name
        FROM quotations
        WHERE store_id IS NOT NULL AND needs_store_review = 0 AND sales_person_name IS NOT NULL AND TRIM(sales_person_name) != ''
      `)
      .all() as Array<{ store_id: string; sp_name: string }>;
    const insertSpStmt = database.prepare('INSERT INTO sales_persons (id, store_id, name, is_active, created_at) VALUES (?, ?, ?, 1, ?)');

    for (const h of historicalSps) {
      const st = resolveSync(h.store_id);
      if (!st) continue;
      const cleanName = h.sp_name.trim();
      const key = `${st.id}::${cleanName.toLowerCase()}`;
      if (!existingSpKeys.has(key)) {
        existingSpKeys.add(key);
        insertSpStmt.run(randomUUID(), st.id, cleanName, now);
      }
    }

    const starterSalesPersons: Record<string, string[]> = {
      whitefield: ['Nandish', 'Ravi'],
      battarahalli: ['Kiran Kumar', 'Praveen B'],
      basavanagudi: ['Raghavendra M', 'Deepak S'],
      hoskote: ['Mahesh G', 'Venkatesh R'],
      kolar: ['Santosh K', 'Harish N'],
    };
    const countByStoreStmt = database.prepare('SELECT COUNT(*) as cnt FROM sales_persons WHERE store_id = ? AND is_active = 1');
    for (const s of HARITHA_STORES) {
      const countRow = countByStoreStmt.get(s.id) as { cnt: number };
      if ((countRow?.cnt || 0) === 0) {
        for (const spName of starterSalesPersons[s.id] || []) {
          const key = `${s.id}::${spName.toLowerCase()}`;
          if (!existingSpKeys.has(key)) {
            existingSpKeys.add(key);
            insertSpStmt.run(randomUUID(), s.id, spName, now);
          }
        }
      }
    }
  });

  migrationTx();
}

export async function runSafeMigrations(customSqliteDb?: any): Promise<void> {
  if (customSqliteDb) {
    runSafeMigrationsSqliteSync(customSqliteDb);
    return;
  }
  const exec = await ensureDbReady();
  if (exec.dialect === 'postgres') {
    await runCommonSeedAndMigrations(exec);
  } else {
    runSafeMigrationsSqliteSync(getRawSqliteDb());
  }
}

// ---------------- Settings & Sequence Operations ----------------

async function _getSettings(exec: DbExecutor): Promise<DealershipSettings> {
  const row = await exec.queryOne<any>('SELECT * FROM settings WHERE id = 1');
  if (!row) {
    throw new Error('Settings not initialized');
  }

  let notes: string[] = [];
  try {
    notes = JSON.parse(row.default_notes);
  } catch {
    notes = DEFAULT_NOTES;
  }

  return {
    companyName: row.company_name,
    tagline: row.tagline || '',
    address: row.address || '',
    phone: row.phone || '',
    email: row.email || '',
    gstNumber: row.gst_number || '',
    bankName: row.bank_name || 'IDFC FIRST',
    accountName: row.account_name || 'HARITHA ENTERPRISES',
    accountNumber: row.account_number || '10240352737',
    ifscCode: row.ifsc_code || 'IDFB0080153',
    swiftCode: row.swift_code || 'IDFBINBBMUM',
    branch: row.branch || 'Whitefield Branch',
    upiId: row.upi_id || '',
    quotationPrefix: row.quotation_prefix || 'HE-2026-',
    nextSequence: Number(row.next_sequence || 1),
    defaultDiscount: Number(row.default_discount ?? 25),
    defaultNotes: notes,
    defaultPaymentTerms: row.default_payment_terms || '',
  };
}

export async function getSettings(): Promise<DealershipSettings> {
  const exec = await ensureDbReady();
  return _getSettings(exec);
}

export async function updateSettings(settings: Partial<DealershipSettings>): Promise<DealershipSettings> {
  const exec = await ensureDbReady();
  const current = await _getSettings(exec);
  const merged = { ...current, ...settings };

  await exec.execute(
    `UPDATE settings SET
      company_name = ?,
      tagline = ?,
      address = ?,
      phone = ?,
      email = ?,
      gst_number = ?,
      bank_name = ?,
      account_name = ?,
      account_number = ?,
      ifsc_code = ?,
      swift_code = ?,
      branch = ?,
      upi_id = ?,
      quotation_prefix = ?,
      next_sequence = ?,
      default_discount = ?,
      default_notes = ?,
      default_payment_terms = ?
    WHERE id = 1`,
    [
      merged.companyName,
      merged.tagline || '',
      merged.address,
      merged.phone,
      merged.email,
      merged.gstNumber,
      merged.bankName,
      merged.accountName,
      merged.accountNumber,
      merged.ifscCode,
      merged.swiftCode,
      merged.branch,
      merged.upiId,
      merged.quotationPrefix,
      merged.nextSequence,
      merged.defaultDiscount,
      JSON.stringify(merged.defaultNotes),
      merged.defaultPaymentTerms,
    ]
  );

  return merged;
}

async function _getNextQuotationNumber(exec: DbExecutor): Promise<string> {
  const row = await exec.queryOne<{ quotation_prefix: string; next_sequence: number }>(
    exec.dialect === 'postgres'
      ? 'SELECT quotation_prefix, next_sequence FROM settings WHERE id = 1 FOR UPDATE'
      : 'SELECT quotation_prefix, next_sequence FROM settings WHERE id = 1'
  );
  const prefix = row?.quotation_prefix || 'HE-2026-';
  let seq = Number(row?.next_sequence || 1);

  while (true) {
    const candidate = `${prefix}${String(seq).padStart(4, '0')}`;
    const exists = await exec.queryOne('SELECT 1 FROM quotations WHERE quotation_number = ?', [candidate]);
    if (!exists) {
      if (seq !== Number(row?.next_sequence || 1)) {
        await exec.execute('UPDATE settings SET next_sequence = ? WHERE id = 1', [seq]);
      }
      return candidate;
    }
    seq += 1;
  }
}

export async function getNextQuotationNumber(): Promise<string> {
  const exec = await ensureDbReady();
  return _getNextQuotationNumber(exec);
}

export async function incrementQuotationSequence(execOverride?: DbExecutor): Promise<void> {
  const exec = execOverride || (await ensureDbReady());
  await exec.execute('UPDATE settings SET next_sequence = next_sequence + 1 WHERE id = 1');
}

// ---------------- Product Cache Operations ----------------

export async function getCachedProduct(model: string): Promise<OfficialProduct | null> {
  const exec = await ensureDbReady();
  const row = await exec.queryOne<any>('SELECT * FROM product_cache WHERE UPPER(model) = UPPER(?)', [model]);
  if (!row) return null;

  let specs: string[] = [];
  let allImages: string[] = [];
  try { specs = JSON.parse(row.specifications || '[]'); } catch {}
  try { allImages = JSON.parse(row.all_images || '[]'); } catch {}

  return {
    brand: row.brand,
    model: row.model,
    category: row.category,
    productName: row.product_name,
    description: row.description || '',
    specifications: specs,
    mrp: row.mrp !== null && row.mrp !== undefined ? Number(row.mrp) : null,
    imageUrl: row.image_url || '',
    allImages,
    officialUrl: row.official_url || '',
    source: row.source || '',
    lastUpdated: row.last_updated,
    isManualEntry: false,
    confidence: 100,
  };
}

export async function getAllCachedProducts(): Promise<OfficialProduct[]> {
  const exec = await ensureDbReady();
  const rows = await exec.queryAll<any>('SELECT * FROM product_cache ORDER BY last_updated DESC');
  return rows.map((row) => {
    let specs: string[] = [];
    let allImages: string[] = [];
    try { specs = JSON.parse(row.specifications || '[]'); } catch {}
    try { allImages = JSON.parse(row.all_images || '[]'); } catch {}

    return {
      brand: row.brand,
      model: row.model,
      category: row.category,
      productName: row.product_name,
      description: row.description || '',
      specifications: specs,
      mrp: row.mrp !== null && row.mrp !== undefined ? Number(row.mrp) : null,
      imageUrl: row.image_url || '',
      allImages,
      officialUrl: row.official_url || '',
      source: row.source || '',
      lastUpdated: row.last_updated,
      isManualEntry: false,
      confidence: 100,
    };
  });
}

export async function saveCachedProduct(product: OfficialProduct): Promise<void> {
  const exec = await ensureDbReady();
  await exec.execute(
    `INSERT INTO product_cache (
      model, brand, category, product_name, description, specifications, mrp, image_url, all_images, official_url, source, last_updated
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(model) DO UPDATE SET
      brand = excluded.brand,
      category = excluded.category,
      product_name = excluded.product_name,
      description = excluded.description,
      specifications = excluded.specifications,
      mrp = excluded.mrp,
      image_url = excluded.image_url,
      all_images = excluded.all_images,
      official_url = excluded.official_url,
      source = excluded.source,
      last_updated = excluded.last_updated`,
    [
      product.model.toUpperCase(),
      product.brand,
      product.category,
      product.productName,
      product.description || '',
      JSON.stringify(product.specifications || []),
      product.mrp,
      product.imageUrl || '',
      JSON.stringify(product.allImages || []),
      product.officialUrl || '',
      product.source || '',
      product.lastUpdated || new Date().toISOString(),
    ]
  );
}

// ---------------- Quotation Operations ----------------

async function mapRowToQuotation(exec: DbExecutor, row: any): Promise<Quotation> {
  const itemRows = await exec.queryAll<any>(
    'SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY sl_no ASC',
    [row.id]
  );

  const items: QuotationItem[] = itemRows.map((it) => {
    let specs: string[] = [];
    try { specs = JSON.parse(it.specifications || '[]'); } catch {}

    return {
      id: it.id,
      slNo: Number(it.sl_no),
      brand: it.brand as any,
      category: it.category,
      model: it.model,
      productName: it.product_name,
      imageUrl: it.image_url,
      specifications: specs,
      qty: Number(it.qty),
      mrp: Number(it.mrp),
      discountType: it.discount_type as any,
      discountValue: Number(it.discount_value),
      discountAmount: Number(it.discount_amount),
      bestPrice: Number(it.best_price),
      totalPrice: Number(it.total_price),
      isManualOverride: it.is_manual_override === 1,
      officialUrl: it.official_url,
      isManualEntry: it.is_manual_entry === 1,
    };
  });

  const resolvedStore = await resolveDbStore(exec, row.store_id || row.store);
  const storeId = resolvedStore ? resolvedStore.id : row.store_id || null;
  const store = resolvedStore ? resolvedStore.name : row.store || '';
  const needsStoreReview = row.needs_store_review === 1 || !resolvedStore;
  const salesPersonName = row.sales_person_name || '';
  const quotationCreatedBy = row.quotation_created_by || '';
  const referenceArchitectName = row.reference_architect_name || '';
  const nextFollowUpDate = row.next_follow_up_date || '';

  let notes: string[] = [];
  let bankDetails: any = {};
  let companyInfo: any = {};
  try { notes = JSON.parse(row.notes || '[]'); } catch {}
  try { bankDetails = JSON.parse(row.bank_details || '{}'); } catch {}
  try { companyInfo = JSON.parse(row.company_info || '{}'); } catch {}

  return {
    id: row.id,
    quotationNumber: row.quotation_number,
    date: row.quotation_date,
    storeId,
    store,
    needsStoreReview,
    salesPersonName,
    quotationCreatedBy,
    referenceArchitectName,
    nextFollowUpDate,
    customer: {
      name: row.customer_name,
      phone: row.customer_phone || '',
      email: row.customer_email || '',
      address: row.customer_address || '',
      date: row.quotation_date,
      store,
      salesPersonName,
      quotationCreatedBy,
      referenceArchitectName,
      nextFollowUpDate,
    },
    items,
    totalQty: Number(row.total_qty),
    totalMrp: Number(row.total_mrp),
    totalDiscount: Number(row.total_discount),
    grandTotal: Number(row.grand_total),
    notes,
    bankDetails,
    companyInfo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    status: normalizeQuotationStatus(row.status),
  };
}

export async function createQuotation(quotation: Quotation): Promise<Quotation> {
  const exec = await ensureDbReady();
  const resolvedStore = await resolveDbStore(
    exec,
    quotation.storeId || quotation.store || quotation.customer.store
  );
  if (!resolvedStore) {
    throw new Error('A valid Haritha Enterprises store is required to create a quotation.');
  }
  if (resolvedStore.isActive === false) {
    throw new Error(`Store "${resolvedStore.name}" is currently deactivated and cannot create new quotations.`);
  }

  const selectedStoreId = resolvedStore.id;
  const selectedStore = resolvedStore.name;
  const salesPersonName = (quotation.salesPersonName ?? quotation.customer.salesPersonName ?? '').trim();
  const quotationCreatedBy = (quotation.quotationCreatedBy ?? quotation.customer.quotationCreatedBy ?? '').trim();
  const referenceArchitectName = (quotation.referenceArchitectName ?? quotation.customer.referenceArchitectName ?? '').trim();
  const nextFollowUpDate = (quotation.nextFollowUpDate ?? quotation.customer.nextFollowUpDate ?? '').trim();
  const normalizedStatus = normalizeQuotationStatus(quotation.status);

  const savedItems: QuotationItem[] = [];
  let assignedQuotationNumber = quotation.quotationNumber;

  await withTransaction(async (tx) => {
    const numberConflict = await tx.queryOne('SELECT 1 FROM quotations WHERE quotation_number = ?', [
      assignedQuotationNumber,
    ]);
    if (!assignedQuotationNumber || numberConflict) {
      assignedQuotationNumber = await _getNextQuotationNumber(tx);
    }

    await tx.execute(
      `INSERT INTO quotations (
        id, quotation_number, quotation_date, store, store_id, needs_store_review,
        sales_person_name, quotation_created_by, reference_architect_name, next_follow_up_date,
        customer_name, customer_phone, customer_email, customer_address,
        total_qty, total_mrp, total_discount, grand_total, notes, bank_details, company_info, created_at, updated_at, status
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        quotation.id,
        assignedQuotationNumber,
        quotation.date,
        selectedStore,
        selectedStoreId,
        salesPersonName,
        quotationCreatedBy,
        referenceArchitectName,
        nextFollowUpDate,
        quotation.customer.name,
        quotation.customer.phone || '',
        quotation.customer.email || '',
        quotation.customer.address || '',
        quotation.totalQty,
        quotation.totalMrp,
        quotation.totalDiscount,
        quotation.grandTotal,
        JSON.stringify(quotation.notes),
        JSON.stringify(quotation.bankDetails),
        JSON.stringify(quotation.companyInfo),
        quotation.createdAt,
        quotation.updatedAt,
        normalizedStatus,
      ]
    );

    const seenItemIds = new Set<string>();
    for (let idx = 0; idx < quotation.items.length; idx++) {
      const item = quotation.items[idx];
      let uniqueItemId = (item.id || '').trim();
      const existsInDb = uniqueItemId
        ? await tx.queryOne('SELECT 1 FROM quotation_items WHERE id = ?', [uniqueItemId])
        : null;
      if (!uniqueItemId || seenItemIds.has(uniqueItemId) || existsInDb) {
        uniqueItemId = randomUUID();
      }
      seenItemIds.add(uniqueItemId);

      const savedItem: QuotationItem = {
        ...item,
        id: uniqueItemId,
        slNo: idx + 1,
      };
      savedItems.push(savedItem);

      await tx.execute(
        `INSERT INTO quotation_items (
          id, quotation_id, sl_no, brand, category, model, product_name, image_url, specifications,
          qty, mrp, discount_type, discount_value, discount_amount, best_price, total_price, is_manual_override,
          official_url, is_manual_entry
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uniqueItemId,
          quotation.id,
          savedItem.slNo,
          savedItem.brand,
          savedItem.category,
          savedItem.model,
          savedItem.productName,
          savedItem.imageUrl,
          JSON.stringify(savedItem.specifications || []),
          savedItem.qty,
          savedItem.mrp,
          savedItem.discountType,
          savedItem.discountValue,
          savedItem.discountAmount,
          savedItem.bestPrice,
          savedItem.totalPrice,
          savedItem.isManualOverride ? 1 : 0,
          savedItem.officialUrl || '',
          savedItem.isManualEntry ? 1 : 0,
        ]
      );
    }

    await incrementQuotationSequence(tx);
  });

  return {
    ...quotation,
    quotationNumber: assignedQuotationNumber,
    status: normalizedStatus,
    items: savedItems,
    storeId: selectedStoreId,
    store: selectedStore,
    needsStoreReview: false,
    salesPersonName,
    quotationCreatedBy,
    referenceArchitectName,
    nextFollowUpDate,
    customer: {
      ...quotation.customer,
      store: selectedStore,
      salesPersonName,
      quotationCreatedBy,
      referenceArchitectName,
      nextFollowUpDate,
    },
  };
}

async function _getQuotationById(exec: DbExecutor, id: string): Promise<Quotation | null> {
  const row = await exec.queryOne<any>('SELECT * FROM quotations WHERE id = ?', [id]);
  if (!row) return null;
  return mapRowToQuotation(exec, row);
}

export async function getQuotationById(id: string): Promise<Quotation | null> {
  const exec = await ensureDbReady();
  return _getQuotationById(exec, id);
}

function normalizeQuotationIsoDate(dateStr?: string | null, fallbackCreatedAt?: string | null): string {
  const raw = (dateStr || '').trim();
  const ddmmyyyy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if (ddmmyyyy) {
    return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  }
  const yyyymmdd = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (yyyymmdd) {
    return `${yyyymmdd[1]}-${yyyymmdd[2]}-${yyyymmdd[3]}`;
  }
  return (fallbackCreatedAt || '').slice(0, 10);
}

export async function getAllQuotations(
  query?: string,
  salesPerson?: string,
  filter?: {
    storeId?: StoreId | null;
    storeIds?: string[] | null;
    needsReviewOnly?: boolean;
    status?: string | null;
    dateFrom?: string | null;
    dateTo?: string | null;
  }
): Promise<Quotation[]> {
  const exec = await ensureDbReady();
  const conditions: string[] = [];
  const params: any[] = [];
  let joinItems = false;

  if (filter?.storeId) {
    conditions.push('q.store_id = ? AND q.needs_store_review = 0');
    params.push(filter.storeId);
  } else if (filter?.storeIds !== undefined && filter?.storeIds !== null) {
    if (filter.storeIds.length === 0) {
      return [];
    }
    const placeholders = filter.storeIds.map(() => '?').join(', ');
    conditions.push(`q.store_id IN (${placeholders}) AND q.needs_store_review = 0`);
    params.push(...filter.storeIds);
  } else if (filter?.needsReviewOnly) {
    conditions.push('q.needs_store_review = 1');
  }

  if (filter?.status && filter.status.trim()) {
    conditions.push('q.status = ?');
    params.push(filter.status.trim());
  }

  if (query && query.trim()) {
    const q = `%${query.trim().toLowerCase()}%`;
    joinItems = true;
    conditions.push(`(
      LOWER(q.quotation_number) LIKE ?
      OR LOWER(q.customer_name) LIKE ?
      OR LOWER(q.store) LIKE ?
      OR LOWER(q.sales_person_name) LIKE ?
      OR LOWER(q.quotation_created_by) LIKE ?
      OR LOWER(q.reference_architect_name) LIKE ?
      OR LOWER(qi.model) LIKE ?
      OR LOWER(qi.product_name) LIKE ?
    )`);
    params.push(q, q, q, q, q, q, q, q);
  }

  if (salesPerson !== undefined && salesPerson.trim() !== '') {
    if (salesPerson === '__UNASSIGNED__') {
      conditions.push("(q.sales_person_name IS NULL OR TRIM(q.sales_person_name) = '')");
    } else {
      conditions.push('LOWER(TRIM(q.sales_person_name)) = LOWER(TRIM(?))');
      params.push(salesPerson);
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT ${joinItems ? 'DISTINCT ' : ''}q.*
    FROM quotations q
    ${joinItems ? 'LEFT JOIN quotation_items qi ON q.id = qi.quotation_id' : ''}
    ${whereClause}
    ORDER BY q.created_at DESC
  `;

  const rows = await exec.queryAll<any>(sql, params);
  let mapped = await Promise.all(rows.map((row) => mapRowToQuotation(exec, row)));

  const dateFrom = (filter?.dateFrom || '').trim();
  const dateTo = (filter?.dateTo || '').trim();
  if (dateFrom || dateTo) {
    mapped = mapped.filter((q) => {
      const iso = normalizeQuotationIsoDate(q.date, q.createdAt);
      if (!iso) return false;
      if (dateFrom && iso < dateFrom) return false;
      if (dateTo && iso > dateTo) return false;
      return true;
    });
  }

  return mapped;
}

export async function duplicateQuotation(id: string): Promise<Quotation | null> {
  const original = await getQuotationById(id);
  if (!original) return null;

  const newQuotationNumber = await getNextQuotationNumber();
  const newId = randomUUID();
  const now = new Date().toISOString();
  const dateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

  const duplicated: Quotation = {
    ...original,
    id: newId,
    quotationNumber: newQuotationNumber,
    date: dateStr,
    storeId: original.storeId || undefined,
    store: original.store || '',
    salesPersonName: original.salesPersonName || '',
    quotationCreatedBy: original.quotationCreatedBy || '',
    referenceArchitectName: original.referenceArchitectName || '',
    nextFollowUpDate: original.nextFollowUpDate || '',
    customer: {
      ...original.customer,
      date: dateStr,
      store: original.store || '',
      salesPersonName: original.salesPersonName || '',
      quotationCreatedBy: original.quotationCreatedBy || '',
      referenceArchitectName: original.referenceArchitectName || '',
      nextFollowUpDate: original.nextFollowUpDate || '',
    },
    items: original.items.map((it) => ({
      ...it,
      id: randomUUID(),
    })),
    createdAt: now,
    updatedAt: now,
    status: 'New Quotation Shared',
  };

  return createQuotation(duplicated);
}

export async function updateQuotationStatus(id: string, status: QuotationStatus): Promise<Quotation | null> {
  if (!(QUOTATION_STATUS_OPTIONS as readonly string[]).includes(status)) {
    throw new Error(`Invalid quotation status: ${status}`);
  }
  const exec = await ensureDbReady();
  const existing = await exec.queryOne('SELECT id FROM quotations WHERE id = ?', [id]);
  if (!existing) return null;

  await exec.execute('UPDATE quotations SET status = ?, updated_at = ? WHERE id = ?', [
    status,
    new Date().toISOString(),
    id,
  ]);

  return _getQuotationById(exec, id);
}

export async function hasMultipleQuotationsForCustomer(customerName: string): Promise<boolean> {
  const trimmed = (customerName || '').trim();
  if (!trimmed) return false;
  const exec = await ensureDbReady();
  const row = await exec.queryOne<{ cnt: number | string }>(
    'SELECT COUNT(*) as cnt FROM quotations WHERE LOWER(TRIM(customer_name)) = LOWER(TRIM(?))',
    [trimmed]
  );
  return Number(row?.cnt || 0) > 1;
}

export async function assignQuotationStore(id: string, storeId: StoreId): Promise<Quotation | null> {
  const exec = await ensureDbReady();
  const resolved = await resolveDbStore(exec, storeId);
  if (!resolved) {
    throw new Error(`Invalid target store: ${storeId}`);
  }
  const existing = await exec.queryOne('SELECT id FROM quotations WHERE id = ?', [id]);
  if (!existing) return null;

  await exec.execute(
    'UPDATE quotations SET store_id = ?, store = ?, needs_store_review = 0, updated_at = ? WHERE id = ?',
    [resolved.id, resolved.name, new Date().toISOString(), id]
  );

  return _getQuotationById(exec, id);
}

export async function deleteQuotation(id: string): Promise<boolean> {
  await withTransaction(async (tx) => {
    await tx.execute('DELETE FROM quotation_items WHERE quotation_id = ?', [id]);
    await tx.execute('DELETE FROM quotations WHERE id = ?', [id]);
  });
  return true;
}

// ---------------- Auth, RBAC, Store Account & Audit Operations ----------------

export class AuthPermissionError extends Error {
  status: number;
  constructor(message: string, status: number = 403) {
    super(message);
    this.status = status;
  }
}

const SENSITIVE_AUDIT_KEY_PATTERN = /password|hash|token|secret|recoverykey|apikey|cookie/i;

function sanitizeAuditMetadata(metadata: unknown): Record<string, unknown> {
  if (!metadata || typeof metadata !== 'object') return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metadata as Record<string, unknown>)) {
    if (SENSITIVE_AUDIT_KEY_PATTERN.test(k)) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = sanitizeAuditMetadata(v);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

async function _recordAuditLog(
  exec: DbExecutor,
  entry: {
    actorId: string;
    actorUsername: string;
    actorRole: UserRole | string;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  const safeMeta = JSON.stringify(sanitizeAuditMetadata(entry.metadata));
  await exec.execute(
    `INSERT INTO audit_logs (id, actor_id, actor_username, actor_role, action, target_type, target_id, metadata, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      randomUUID(),
      entry.actorId,
      entry.actorUsername,
      entry.actorRole,
      entry.action,
      entry.targetType,
      entry.targetId,
      safeMeta,
      new Date().toISOString(),
    ]
  );
}

export async function recordAuditLog(entry: {
  actorId: string;
  actorUsername: string;
  actorRole: UserRole | string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const exec = await ensureDbReady();
  await _recordAuditLog(exec, entry);
}

export async function getAuditLogs(opts?: {
  limit?: number;
  actorId?: string;
  action?: string;
}): Promise<AuditLogEntry[]> {
  const exec = await ensureDbReady();
  const limit = Math.min(Math.max(1, opts?.limit ?? 100), 500);
  const conditions: string[] = [];
  const params: any[] = [];

  if (opts?.actorId?.trim()) {
    conditions.push('actor_id = ?');
    params.push(opts.actorId.trim());
  }
  if (opts?.action?.trim()) {
    conditions.push('action = ?');
    params.push(opts.action.trim());
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await exec.queryAll<any>(
    `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT ?`,
    [...params, limit]
  );

  return rows.map((r) => {
    let parsedMeta: Record<string, unknown> = {};
    try { parsedMeta = JSON.parse(r.metadata || '{}'); } catch {}
    return {
      id: r.id,
      actorId: r.actor_id,
      actorUsername: r.actor_username,
      actorRole: r.actor_role as UserRole,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      metadata: parsedMeta,
      createdAt: r.created_at,
    };
  });
}

function parsePermissionsJson(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((p) => typeof p === 'string') : [];
  } catch {
    return [];
  }
}

async function _getAdminAssignedStoreIds(exec: DbExecutor, adminId: string): Promise<string[]> {
  const rows = await exec.queryAll<{ store_id: string }>(
    'SELECT store_id FROM admin_store_assignments WHERE admin_id = ? ORDER BY store_id ASC',
    [adminId]
  );
  return rows.map((r) => r.store_id);
}

export async function getAdminAssignedStoreIds(adminId: string): Promise<string[]> {
  const exec = await ensureDbReady();
  return _getAdminAssignedStoreIds(exec, adminId);
}

async function mapAccountRow(exec: DbExecutor, row: any): Promise<StoreAccountPublic> {
  const assignedStoreIds =
    row.role === 'ADMIN'
      ? await _getAdminAssignedStoreIds(exec, row.id)
      : row.store_id
        ? [row.store_id]
        : [];

  return {
    id: row.id,
    username: row.username,
    role: row.role as UserRole,
    storeId: (row.store_id as StoreId | null) || null,
    storeName: row.store_name,
    isActive: row.is_active === 1,
    tokenVersion: typeof row.token_version === 'number' ? row.token_version : 1,
    recoveryEmail: row.recovery_email || null,
    hasRecoveryKey: !!row.recovery_key_hash,
    fullName: row.full_name || '',
    email: row.email || '',
    storeScope: row.role === 'ADMIN' && row.store_scope === 'ASSIGNED' ? 'ASSIGNED' : 'ALL',
    assignedStoreIds,
    permissions: parsePermissionsJson(row.permissions),
    createdBy: row.created_by || null,
    lastLoginAt: row.last_login_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function authenticateStoreAccount(username: string, password: string): Promise<AuthUser | null> {
  const cleanUser = (username || '').trim().toLowerCase();
  if (!cleanUser || !password) return null;
  const exec = await ensureDbReady();
  const row = await exec.queryOne<any>(
    'SELECT * FROM store_accounts WHERE LOWER(username) = ? AND is_active = 1',
    [cleanUser]
  );
  if (!row) return null;

  if (!verifyPassword(password, row.password_hash)) {
    return null;
  }

  if (row.role === 'STORE' && row.store_id) {
    const storeRow = await exec.queryOne<{ is_active: number }>('SELECT is_active FROM stores WHERE id = ?', [
      row.store_id,
    ]);
    if (storeRow && storeRow.is_active !== 1) {
      throw new AuthPermissionError('This store has been deactivated. Contact Super Admin.', 403);
    }
  }

  const now = new Date().toISOString();
  await exec.execute('UPDATE store_accounts SET last_login_at = ? WHERE id = ?', [now, row.id]);

  const pub = await mapAccountRow(exec, row);
  return {
    id: pub.id,
    username: pub.username,
    role: pub.role,
    storeId: pub.storeId,
    storeName: pub.storeName,
    tokenVersion: pub.tokenVersion,
    fullName: pub.fullName,
    email: pub.email,
    storeScope: pub.role === 'SUPER_ADMIN' ? 'ALL' : pub.storeScope,
    assignedStoreIds: pub.assignedStoreIds,
    permissions: pub.permissions,
  };
}

async function _getStoreAccountById(exec: DbExecutor, id: string): Promise<StoreAccountPublic | null> {
  const row = await exec.queryOne<any>('SELECT * FROM store_accounts WHERE id = ?', [id]);
  if (!row) return null;
  return mapAccountRow(exec, row);
}

export async function getStoreAccountById(id: string): Promise<StoreAccountPublic | null> {
  const exec = await ensureDbReady();
  return _getStoreAccountById(exec, id);
}

export async function getAllStoreAccounts(
  roleFilter?: 'STORE' | 'ADMIN' | 'SUPER_ADMIN'
): Promise<StoreAccountPublic[]> {
  const exec = await ensureDbReady();
  const rows = roleFilter
    ? await exec.queryAll<any>('SELECT * FROM store_accounts WHERE role = ? ORDER BY id ASC', [roleFilter])
    : await exec.queryAll<any>(
        "SELECT * FROM store_accounts ORDER BY CASE WHEN role = 'SUPER_ADMIN' THEN 0 WHEN role = 'ADMIN' THEN 1 ELSE 2 END, id ASC"
      );
  return Promise.all(rows.map((row) => mapAccountRow(exec, row)));
}

export async function getStoreAccountsByAssignedStoreIds(
  storeIds?: string[] | null
): Promise<StoreAccountPublic[]> {
  const all = await getAllStoreAccounts('STORE');
  if (!storeIds) return all;
  const allowed = new Set(storeIds);
  return all.filter((acc) => acc.storeId && allowed.has(acc.storeId));
}

export async function updateStoreAccountCredentials(
  accountId: string,
  opts: { newUsername?: string; newPassword?: string },
  execOverride?: DbExecutor
): Promise<StoreAccountPublic> {
  const exec = execOverride || (await ensureDbReady());
  const existing = await exec.queryOne<any>('SELECT * FROM store_accounts WHERE id = ?', [accountId]);
  if (!existing) {
    throw new AuthPermissionError('Account not found.', 404);
  }

  const nextUsername = opts.newUsername ? opts.newUsername.trim().toLowerCase() : existing.username;
  if (!nextUsername || nextUsername.length < 3) {
    throw new AuthPermissionError('Username must be at least 3 characters.', 400);
  }
  if (!/^[a-z0-9_.-]+$/.test(nextUsername)) {
    throw new AuthPermissionError(
      'Username may only contain letters, numbers, dots, underscores, or hyphens.',
      400
    );
  }

  const conflict = await exec.queryOne(
    'SELECT id FROM store_accounts WHERE LOWER(username) = ? AND id != ?',
    [nextUsername, accountId]
  );
  if (conflict) {
    throw new AuthPermissionError(`Username "${nextUsername}" is already in use by another account.`, 400);
  }

  let nextHash = existing.password_hash;
  let bumpToken = false;
  if (opts.newPassword !== undefined && opts.newPassword !== '') {
    const pwErr = validatePasswordStrength(opts.newPassword);
    if (pwErr) {
      throw new AuthPermissionError(pwErr, 400);
    }
    nextHash = hashPassword(opts.newPassword);
    bumpToken = true;
  }

  const now = new Date().toISOString();
  await exec.execute(
    'UPDATE store_accounts SET username = ?, password_hash = ?, token_version = token_version + ?, updated_at = ? WHERE id = ?',
    [nextUsername, nextHash, bumpToken ? 1 : 0, now, accountId]
  );

  return (await _getStoreAccountById(exec, accountId))!;
}

export async function resetStoreAccountByAdmin(
  actingAdminId: string,
  targetAccountId: string,
  opts: { newUsername?: string; newPassword?: string }
): Promise<StoreAccountPublic> {
  const exec = await ensureDbReady();
  const actingAdmin = await exec.queryOne<any>(
    'SELECT id, username, role, is_active, store_scope FROM store_accounts WHERE id = ?',
    [actingAdminId]
  );

  if (
    !actingAdmin ||
    actingAdmin.is_active !== 1 ||
    (actingAdmin.role !== 'ADMIN' && actingAdmin.role !== 'SUPER_ADMIN')
  ) {
    throw new AuthPermissionError('Forbidden: Administrator access required.', 403);
  }

  const target = await exec.queryOne<any>('SELECT * FROM store_accounts WHERE id = ?', [targetAccountId]);
  if (!target) {
    throw new AuthPermissionError('Target store account not found.', 404);
  }

  if (target.role !== 'STORE') {
    throw new AuthPermissionError(
      'Forbidden: Store credential reset cannot modify ADMIN or SUPER_ADMIN accounts.',
      403
    );
  }

  if (actingAdmin.role === 'ADMIN' && actingAdmin.store_scope === 'ASSIGNED') {
    const assigned = new Set(await _getAdminAssignedStoreIds(exec, actingAdminId));
    if (!target.store_id || !assigned.has(target.store_id)) {
      throw new AuthPermissionError('Forbidden: You are not assigned to this store.', 403);
    }
  }

  const updated = await updateStoreAccountCredentials(targetAccountId, opts, exec);
  await _recordAuditLog(exec, {
    actorId: actingAdmin.id,
    actorUsername: actingAdmin.username,
    actorRole: actingAdmin.role,
    action: 'RESET_STORE_CREDENTIALS',
    targetType: 'STORE_ACCOUNT',
    targetId: target.id,
    metadata: {
      targetUsername: updated.username,
      storeId: target.store_id,
      passwordUpdated: !!(opts.newPassword && opts.newPassword.trim()),
    },
  });
  return updated;
}

export async function resetPasswordBySuperAdmin(
  actingSuperAdminId: string,
  targetAccountId: string,
  opts: { newUsername?: string; newPassword?: string }
): Promise<StoreAccountPublic> {
  const exec = await ensureDbReady();
  const acting = await exec.queryOne<any>(
    'SELECT id, username, role, is_active FROM store_accounts WHERE id = ?',
    [actingSuperAdminId]
  );

  if (!acting || acting.is_active !== 1 || acting.role !== 'SUPER_ADMIN') {
    throw new AuthPermissionError('Forbidden: Super Admin access required.', 403);
  }

  const target = await exec.queryOne<any>('SELECT * FROM store_accounts WHERE id = ?', [targetAccountId]);
  if (!target) {
    throw new AuthPermissionError('Target account not found.', 404);
  }

  if (target.role === 'SUPER_ADMIN') {
    throw new AuthPermissionError(
      'Forbidden: SUPER_ADMIN cannot reset or modify another SUPER_ADMIN account.',
      403
    );
  }

  const updated = await updateStoreAccountCredentials(targetAccountId, opts, exec);
  await _recordAuditLog(exec, {
    actorId: acting.id,
    actorUsername: acting.username,
    actorRole: acting.role,
    action: target.role === 'ADMIN' ? 'RESET_ADMIN_CREDENTIALS' : 'RESET_STORE_CREDENTIALS',
    targetType: target.role === 'ADMIN' ? 'ADMIN_ACCOUNT' : 'STORE_ACCOUNT',
    targetId: target.id,
    metadata: {
      targetUsername: updated.username,
      targetRole: target.role,
      passwordUpdated: !!(opts.newPassword && opts.newPassword.trim()),
    },
  });
  return updated;
}

export async function createAdminBySuperAdmin(
  actingSuperAdminId: string,
  input: {
    username: string;
    password: string;
    fullName?: string;
    email?: string;
    storeScope?: 'ALL' | 'ASSIGNED';
    assignedStoreIds?: string[];
    permissions?: string[];
    recoveryEmail?: string;
  }
): Promise<StoreAccountPublic> {
  const exec = await ensureDbReady();
  const acting = await exec.queryOne<any>(
    'SELECT id, username, role, is_active FROM store_accounts WHERE id = ?',
    [actingSuperAdminId]
  );
  if (!acting || acting.is_active !== 1 || acting.role !== 'SUPER_ADMIN') {
    throw new AuthPermissionError('Forbidden: Super Admin access required.', 403);
  }

  const cleanUsername = (input.username || '').trim().toLowerCase();
  if (!cleanUsername || cleanUsername.length < 3) {
    throw new AuthPermissionError('Username must be at least 3 characters.', 400);
  }
  if (!/^[a-z0-9_.-]+$/.test(cleanUsername)) {
    throw new AuthPermissionError(
      'Username may only contain letters, numbers, dots, underscores, or hyphens.',
      400
    );
  }
  const existingUser = await exec.queryOne('SELECT id FROM store_accounts WHERE LOWER(username) = ?', [
    cleanUsername,
  ]);
  if (existingUser) {
    throw new AuthPermissionError(`Username "${cleanUsername}" is already taken.`, 400);
  }

  const pwErr = validatePasswordStrength(input.password);
  if (pwErr) {
    throw new AuthPermissionError(pwErr, 400);
  }

  const storeScope: 'ALL' | 'ASSIGNED' = input.storeScope === 'ASSIGNED' ? 'ASSIGNED' : 'ALL';
  const validStoreIds: string[] = [];
  if (storeScope === 'ASSIGNED' && Array.isArray(input.assignedStoreIds)) {
    for (const sid of input.assignedStoreIds) {
      const s = await resolveDbStore(exec, sid);
      if (!s) throw new AuthPermissionError(`Invalid store assigned: ${sid}`, 400);
      if (!validStoreIds.includes(s.id)) validStoreIds.push(s.id);
    }
  }

  const validPermSet = new Set<string>(ADMIN_PERMISSION_OPTIONS);
  const permissions = Array.isArray(input.permissions)
    ? input.permissions.filter((p) => validPermSet.has(p))
    : [...ADMIN_PERMISSION_OPTIONS];

  const cleanEmail = (input.email || '').trim().toLowerCase();
  const cleanRecoveryEmail = (input.recoveryEmail || cleanEmail || '').trim().toLowerCase() || null;
  const fullName = (input.fullName || cleanUsername).trim();
  const storeName =
    storeScope === 'ALL'
      ? 'All Stores (Administrator)'
      : validStoreIds.length > 0
        ? `Assigned Stores (${validStoreIds.length})`
        : 'Assigned Stores (0)';

  const id = `admin_${randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO store_accounts (
        id, username, role, store_id, store_name, password_hash, is_active, token_version,
        recovery_email, full_name, email, store_scope, permissions, created_by, created_at, updated_at
      ) VALUES (?, ?, 'ADMIN', NULL, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        cleanUsername,
        storeName,
        hashPassword(input.password),
        cleanRecoveryEmail,
        fullName,
        cleanEmail,
        storeScope,
        JSON.stringify(permissions),
        acting.id,
        now,
        now,
      ]
    );

    if (storeScope === 'ASSIGNED') {
      for (const sid of validStoreIds) {
        await tx.execute(
          `INSERT INTO admin_store_assignments (admin_id, store_id, assigned_by, created_at)
           VALUES (?, ?, ?, ?) ON CONFLICT (admin_id, store_id) DO NOTHING`,
          [id, sid, acting.id, now]
        );
      }
    }

    await _recordAuditLog(tx, {
      actorId: acting.id,
      actorUsername: acting.username,
      actorRole: acting.role,
      action: 'CREATE_ADMIN_ACCOUNT',
      targetType: 'ADMIN_ACCOUNT',
      targetId: id,
      metadata: {
        username: cleanUsername,
        storeScope,
        assignedStoreIds: validStoreIds,
        permissions,
      },
    });
  });

  return (await getStoreAccountById(id))!;
}

export async function updateAdminBySuperAdmin(
  actingSuperAdminId: string,
  targetAdminId: string,
  updates: {
    fullName?: string;
    email?: string;
    isActive?: boolean;
    storeScope?: 'ALL' | 'ASSIGNED';
    assignedStoreIds?: string[];
    permissions?: string[];
    recoveryEmail?: string | null;
  }
): Promise<StoreAccountPublic> {
  const exec = await ensureDbReady();
  const acting = await exec.queryOne<any>(
    'SELECT id, username, role, is_active FROM store_accounts WHERE id = ?',
    [actingSuperAdminId]
  );
  if (!acting || acting.is_active !== 1 || acting.role !== 'SUPER_ADMIN') {
    throw new AuthPermissionError('Forbidden: Super Admin access required.', 403);
  }

  const target = await exec.queryOne<any>('SELECT * FROM store_accounts WHERE id = ?', [targetAdminId]);
  if (!target) {
    throw new AuthPermissionError('Admin account not found.', 404);
  }
  if (target.role !== 'ADMIN') {
    throw new AuthPermissionError('Forbidden: This endpoint can only manage ADMIN accounts.', 403);
  }

  const nextFullName = updates.fullName !== undefined ? updates.fullName.trim() : target.full_name || '';
  const nextEmail = updates.email !== undefined ? updates.email.trim().toLowerCase() : target.email || '';
  const nextRecoveryEmail =
    updates.recoveryEmail !== undefined
      ? (updates.recoveryEmail || '').trim().toLowerCase() || null
      : target.recovery_email || null;
  const nextIsActive = updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : target.is_active;
  const nextScope: 'ALL' | 'ASSIGNED' =
    updates.storeScope !== undefined
      ? updates.storeScope === 'ASSIGNED'
        ? 'ASSIGNED'
        : 'ALL'
      : target.store_scope === 'ASSIGNED'
        ? 'ASSIGNED'
        : 'ALL';

  const validPermSet = new Set<string>(ADMIN_PERMISSION_OPTIONS);
  const nextPermissions =
    updates.permissions !== undefined
      ? updates.permissions.filter((p) => validPermSet.has(p))
      : parsePermissionsJson(target.permissions);

  let nextAssignedStoreIds = await _getAdminAssignedStoreIds(exec, targetAdminId);
  if (updates.assignedStoreIds !== undefined) {
    const validated: string[] = [];
    for (const sid of updates.assignedStoreIds) {
      const s = await resolveDbStore(exec, sid);
      if (!s) throw new AuthPermissionError(`Invalid store assigned: ${sid}`, 400);
      if (!validated.includes(s.id)) validated.push(s.id);
    }
    nextAssignedStoreIds = validated;
  }

  const nextStoreName =
    nextScope === 'ALL' ? 'All Stores (Administrator)' : `Assigned Stores (${nextAssignedStoreIds.length})`;

  const shouldBumpToken =
    updates.isActive === false || updates.storeScope !== undefined || updates.assignedStoreIds !== undefined;
  const now = new Date().toISOString();

  await withTransaction(async (tx) => {
    await tx.execute(
      `UPDATE store_accounts
       SET full_name = ?, email = ?, recovery_email = ?, is_active = ?, store_scope = ?,
           store_name = ?, permissions = ?, token_version = token_version + ?, updated_at = ?
       WHERE id = ? AND role = 'ADMIN'`,
      [
        nextFullName,
        nextEmail,
        nextRecoveryEmail,
        nextIsActive,
        nextScope,
        nextStoreName,
        JSON.stringify(nextPermissions),
        shouldBumpToken ? 1 : 0,
        now,
        targetAdminId,
      ]
    );

    if (updates.assignedStoreIds !== undefined || updates.storeScope === 'ALL') {
      await tx.execute('DELETE FROM admin_store_assignments WHERE admin_id = ?', [targetAdminId]);
      if (nextScope === 'ASSIGNED') {
        for (const sid of nextAssignedStoreIds) {
          await tx.execute(
            `INSERT INTO admin_store_assignments (admin_id, store_id, assigned_by, created_at)
             VALUES (?, ?, ?, ?) ON CONFLICT (admin_id, store_id) DO NOTHING`,
            [targetAdminId, sid, acting.id, now]
          );
        }
      }
    }

    await _recordAuditLog(tx, {
      actorId: acting.id,
      actorUsername: acting.username,
      actorRole: acting.role,
      action: 'UPDATE_ADMIN_ACCOUNT',
      targetType: 'ADMIN_ACCOUNT',
      targetId: targetAdminId,
      metadata: {
        isActive: nextIsActive === 1,
        storeScope: nextScope,
        assignedStoreIds: nextScope === 'ASSIGNED' ? nextAssignedStoreIds : 'ALL',
        permissions: nextPermissions,
      },
    });
  });

  return (await getStoreAccountById(targetAdminId))!;
}

export async function changeOwnAdminPassword(
  actingAdminId: string,
  currentPassword: string,
  newPassword: string
): Promise<AuthUser> {
  const exec = await ensureDbReady();
  const account = await exec.queryOne<any>('SELECT * FROM store_accounts WHERE id = ?', [actingAdminId]);

  if (!account || account.is_active !== 1 || (account.role !== 'ADMIN' && account.role !== 'SUPER_ADMIN')) {
    throw new AuthPermissionError('Forbidden: Administrator account required.', 403);
  }

  if (!currentPassword || !verifyPassword(currentPassword, account.password_hash)) {
    throw new AuthPermissionError('Current password is incorrect.', 401);
  }

  const pwErr = validatePasswordStrength(newPassword);
  if (pwErr) {
    throw new AuthPermissionError(pwErr, 400);
  }

  if (verifyPassword(newPassword, account.password_hash)) {
    throw new AuthPermissionError('New password must be different from your current password.', 400);
  }

  const now = new Date().toISOString();
  const nextHash = hashPassword(newPassword);

  await withTransaction(async (tx) => {
    await tx.execute(
      'UPDATE store_accounts SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ? AND role = ?',
      [nextHash, now, actingAdminId, account.role]
    );
    await tx.execute('UPDATE admin_recovery_tokens SET used_at = ? WHERE account_id = ? AND used_at IS NULL', [
      now,
      actingAdminId,
    ]);
    await _recordAuditLog(tx, {
      actorId: account.id,
      actorUsername: account.username,
      actorRole: account.role,
      action: 'SELF_PASSWORD_CHANGE',
      targetType: account.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN_ACCOUNT' : 'ADMIN_ACCOUNT',
      targetId: account.id,
      metadata: { sessionsInvalidated: true },
    });
  });

  const pub = (await getStoreAccountById(actingAdminId))!;
  return {
    id: pub.id,
    username: pub.username,
    role: pub.role,
    storeId: pub.storeId,
    storeName: pub.storeName,
    tokenVersion: pub.tokenVersion,
    fullName: pub.fullName,
    email: pub.email,
    storeScope: pub.role === 'SUPER_ADMIN' ? 'ALL' : pub.storeScope,
    assignedStoreIds: pub.assignedStoreIds,
    permissions: pub.permissions,
  };
}

export async function updateOwnAdminRecoveryConfig(
  actingAdminId: string,
  opts: { currentPassword: string; recoveryEmail: string; recoveryKey?: string }
): Promise<StoreAccountPublic> {
  const exec = await ensureDbReady();
  const account = await exec.queryOne<any>('SELECT * FROM store_accounts WHERE id = ?', [actingAdminId]);

  if (!account || account.is_active !== 1 || (account.role !== 'ADMIN' && account.role !== 'SUPER_ADMIN')) {
    throw new AuthPermissionError('Forbidden: Administrator account required.', 403);
  }
  if (!opts.currentPassword || !verifyPassword(opts.currentPassword, account.password_hash)) {
    throw new AuthPermissionError('Current password is incorrect.', 401);
  }

  const cleanEmail = (opts.recoveryEmail || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AuthPermissionError('Please enter a valid recovery email address.', 400);
  }

  const emailConflict = await exec.queryOne(
    "SELECT id FROM store_accounts WHERE LOWER(recovery_email) = ? AND id != ? AND role IN ('ADMIN', 'SUPER_ADMIN')",
    [cleanEmail, actingAdminId]
  );
  if (emailConflict) {
    throw new AuthPermissionError('This recovery email is already assigned to another administrator account.', 400);
  }

  let nextRecoveryKeyHash = account.recovery_key_hash;
  if (opts.recoveryKey !== undefined && opts.recoveryKey.trim() !== '') {
    const cleanKey = opts.recoveryKey.trim();
    if (cleanKey.length < 8) {
      throw new AuthPermissionError('Recovery key must be at least 8 characters long.', 400);
    }
    nextRecoveryKeyHash = hashPassword(cleanKey);
  }

  const now = new Date().toISOString();
  await exec.execute(
    'UPDATE store_accounts SET recovery_email = ?, recovery_key_hash = ?, updated_at = ? WHERE id = ? AND role = ?',
    [cleanEmail, nextRecoveryKeyHash, now, actingAdminId, account.role]
  );

  await _recordAuditLog(exec, {
    actorId: account.id,
    actorUsername: account.username,
    actorRole: account.role,
    action: 'SELF_RECOVERY_CONFIG_UPDATE',
    targetType: account.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN_ACCOUNT' : 'ADMIN_ACCOUNT',
    targetId: account.id,
    metadata: { recoveryEmailUpdated: true, recoveryKeyUpdated: !!(opts.recoveryKey && opts.recoveryKey.trim()) },
  });

  return (await getStoreAccountById(actingAdminId))!;
}

// ---------------- Rate Limiting & Admin Account Recovery ----------------

export async function checkAuthRateLimit(
  rateKey: string,
  maxAttempts: number = 5,
  windowMs: number = 15 * 60 * 1000
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const exec = await ensureDbReady();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const row = await exec.queryOne<{ attempts: number; window_start: string; blocked_until: string | null }>(
    'SELECT attempts, window_start, blocked_until FROM auth_rate_limits WHERE rate_key = ?',
    [rateKey]
  );

  if (row?.blocked_until) {
    const blockedMs = new Date(row.blocked_until).getTime();
    if (blockedMs > nowMs) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((blockedMs - nowMs) / 1000)),
      };
    }
  }

  if (!row || nowMs - new Date(row.window_start).getTime() > windowMs) {
    await exec.execute(
      `INSERT INTO auth_rate_limits (rate_key, attempts, window_start, blocked_until)
       VALUES (?, 1, ?, NULL)
       ON CONFLICT(rate_key) DO UPDATE SET attempts = 1, window_start = excluded.window_start, blocked_until = NULL`,
      [rateKey, nowIso]
    );
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const nextAttempts = Number(row.attempts) + 1;
  if (nextAttempts > maxAttempts) {
    const blockIso = new Date(nowMs + windowMs).toISOString();
    await exec.execute('UPDATE auth_rate_limits SET attempts = ?, blocked_until = ? WHERE rate_key = ?', [
      nextAttempts,
      blockIso,
      rateKey,
    ]);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  await exec.execute('UPDATE auth_rate_limits SET attempts = ? WHERE rate_key = ?', [nextAttempts, rateKey]);
  return { allowed: true, retryAfterSeconds: 0 };
}

export async function clearAuthRateLimit(rateKey: string): Promise<void> {
  const exec = await ensureDbReady();
  await exec.execute('DELETE FROM auth_rate_limits WHERE rate_key = ?', [rateKey]);
}

export async function getAdminRecoveryAvailability(
  targetRole: 'ADMIN' | 'SUPER_ADMIN' = 'ADMIN'
): Promise<{
  configured: boolean;
  emailDeliveryConfigured: boolean;
  keyVerificationConfigured: boolean;
}> {
  const exec = await ensureDbReady();
  const hasEmailDelivery = !!(
    process.env.RESEND_API_KEY?.trim() || process.env.HARITHA_RECOVERY_WEBHOOK_URL?.trim()
  );
  const envEmailVar =
    targetRole === 'SUPER_ADMIN'
      ? process.env.HARITHA_SUPER_ADMIN_RECOVERY_EMAIL?.trim()
      : process.env.HARITHA_ADMIN_RECOVERY_EMAIL?.trim();
  const envKeyVar =
    targetRole === 'SUPER_ADMIN'
      ? process.env.HARITHA_SUPER_ADMIN_RECOVERY_KEY?.trim()
      : process.env.HARITHA_ADMIN_RECOVERY_KEY?.trim();

  const envKeyConfigured = !!(envEmailVar && envKeyVar);
  const dbAdminConfigured = await exec.queryOne<{ cnt: number | string }>(
    "SELECT COUNT(*) as cnt FROM store_accounts WHERE role = ? AND is_active = 1 AND recovery_email IS NOT NULL AND TRIM(recovery_email) != '' AND recovery_key_hash IS NOT NULL",
    [targetRole]
  );
  const dbEmailOnlyConfigured = await exec.queryOne<{ cnt: number | string }>(
    "SELECT COUNT(*) as cnt FROM store_accounts WHERE role = ? AND is_active = 1 AND recovery_email IS NOT NULL AND TRIM(recovery_email) != ''",
    [targetRole]
  );

  const keyVerificationConfigured = envKeyConfigured || Number(dbAdminConfigured?.cnt || 0) > 0;
  const emailConfiguredWithProvider =
    hasEmailDelivery && (Number(dbEmailOnlyConfigured?.cnt || 0) > 0 || !!envEmailVar);

  return {
    configured: keyVerificationConfigured || emailConfiguredWithProvider,
    emailDeliveryConfigured: hasEmailDelivery,
    keyVerificationConfigured,
  };
}

export async function issueAdminRecoveryToken(opts: {
  recoveryIdentity: string;
  recoverySecret?: string;
  ttlMinutes?: number;
  targetRole?: 'ADMIN' | 'SUPER_ADMIN';
}): Promise<{ verified: boolean; mode: 'EMAIL' | 'RECOVERY_KEY' | 'NONE'; rawToken?: string; recoveryEmail?: string }> {
  const cleanEmail = (opts.recoveryIdentity || '').trim().toLowerCase();
  if (!cleanEmail) {
    return { verified: false, mode: 'NONE' };
  }

  const targetRole: 'ADMIN' | 'SUPER_ADMIN' = opts.targetRole === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN';
  const exec = await ensureDbReady();
  const hasEmailDelivery = !!(
    process.env.RESEND_API_KEY?.trim() || process.env.HARITHA_RECOVERY_WEBHOOK_URL?.trim()
  );
  const envRecoveryEmail = (
    (targetRole === 'SUPER_ADMIN'
      ? process.env.HARITHA_SUPER_ADMIN_RECOVERY_EMAIL
      : process.env.HARITHA_ADMIN_RECOVERY_EMAIL) || ''
  )
    .trim()
    .toLowerCase();
  const envRecoveryKey = (
    (targetRole === 'SUPER_ADMIN'
      ? process.env.HARITHA_SUPER_ADMIN_RECOVERY_KEY
      : process.env.HARITHA_ADMIN_RECOVERY_KEY) || ''
  ).trim();

  let adminRow = await exec.queryOne<any>(
    'SELECT * FROM store_accounts WHERE role = ? AND is_active = 1 AND LOWER(TRIM(recovery_email)) = ?',
    [targetRole, cleanEmail]
  );

  const bootstrapId = targetRole === 'SUPER_ADMIN' ? 'super_admin' : 'admin';
  if (!adminRow && envRecoveryEmail && timingSafeStringEqual(cleanEmail, envRecoveryEmail)) {
    adminRow = await exec.queryOne<any>(
      'SELECT * FROM store_accounts WHERE id = ? AND role = ? AND is_active = 1',
      [bootstrapId, targetRole]
    );
  }

  if (!adminRow || adminRow.role !== targetRole) {
    return { verified: false, mode: 'NONE' };
  }

  const secret = (opts.recoverySecret || '').trim();
  let ownershipVerified = false;
  let mode: 'EMAIL' | 'RECOVERY_KEY' = 'RECOVERY_KEY';

  if (hasEmailDelivery && !secret) {
    ownershipVerified = true;
    mode = 'EMAIL';
  } else if (secret) {
    if (adminRow.recovery_key_hash && verifyPassword(secret, adminRow.recovery_key_hash)) {
      ownershipVerified = true;
      mode = 'RECOVERY_KEY';
    } else if (
      adminRow.id === bootstrapId &&
      envRecoveryEmail &&
      envRecoveryKey &&
      timingSafeStringEqual(cleanEmail, envRecoveryEmail) &&
      timingSafeStringEqual(secret, envRecoveryKey)
    ) {
      ownershipVerified = true;
      mode = 'RECOVERY_KEY';
    }
  }

  if (!ownershipVerified) {
    return { verified: false, mode: 'NONE' };
  }

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashRecoveryToken(rawToken);
  const nowMs = Date.now();
  const ttlMs = (opts.ttlMinutes ?? 15) * 60 * 1000;
  const nowIso = new Date(nowMs).toISOString();
  const expiresIso = new Date(nowMs + ttlMs).toISOString();

  await withTransaction(async (tx) => {
    await tx.execute('UPDATE admin_recovery_tokens SET used_at = ? WHERE account_id = ? AND used_at IS NULL', [
      nowIso,
      adminRow.id,
    ]);
    await tx.execute(
      'INSERT INTO admin_recovery_tokens (id, account_id, token_hash, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)',
      [randomUUID(), adminRow.id, tokenHash, expiresIso, nowIso]
    );
  });

  return {
    verified: true,
    mode,
    rawToken,
    recoveryEmail: adminRow.recovery_email || envRecoveryEmail || cleanEmail,
  };
}

export async function consumeAdminRecoveryToken(
  rawToken: string,
  newPassword: string,
  expectedRole?: 'ADMIN' | 'SUPER_ADMIN'
): Promise<void> {
  const cleanToken = (rawToken || '').trim();
  if (!cleanToken) {
    throw new AuthPermissionError('Recovery token is required.', 400);
  }

  const pwErr = validatePasswordStrength(newPassword);
  if (pwErr) {
    throw new AuthPermissionError(pwErr, 400);
  }

  const tokenHash = hashRecoveryToken(cleanToken);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  await withTransaction(async (tx) => {
    const tokenRow = await tx.queryOne<any>(
      `SELECT t.id as token_id, t.account_id, t.expires_at, t.used_at, a.role, a.is_active, a.username
       FROM admin_recovery_tokens t
       JOIN store_accounts a ON a.id = t.account_id
       WHERE t.token_hash = ?`,
      [tokenHash]
    );

    if (!tokenRow) {
      throw new AuthPermissionError('Invalid or expired recovery token.', 400);
    }
    const roleAllowed = expectedRole
      ? tokenRow.role === expectedRole
      : tokenRow.role === 'ADMIN' || tokenRow.role === 'SUPER_ADMIN';
    if (!roleAllowed || tokenRow.is_active !== 1) {
      throw new AuthPermissionError('Forbidden: Recovery is restricted to active administrator accounts.', 403);
    }
    if (tokenRow.used_at) {
      throw new AuthPermissionError('This recovery token has already been used.', 400);
    }
    if (new Date(tokenRow.expires_at).getTime() <= nowMs) {
      throw new AuthPermissionError('This recovery token has expired. Please request a new one.', 400);
    }

    const markUsed = await tx.execute(
      'UPDATE admin_recovery_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL',
      [nowIso, tokenRow.token_id]
    );
    if (markUsed.changes !== 1) {
      throw new AuthPermissionError('This recovery token has already been used.', 400);
    }

    await tx.execute('UPDATE admin_recovery_tokens SET used_at = ? WHERE account_id = ? AND used_at IS NULL', [
      nowIso,
      tokenRow.account_id,
    ]);

    const nextHash = hashPassword(newPassword);
    await tx.execute(
      'UPDATE store_accounts SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ? AND role = ?',
      [nextHash, nowIso, tokenRow.account_id, tokenRow.role]
    );

    await _recordAuditLog(tx, {
      actorId: tokenRow.account_id,
      actorUsername: tokenRow.username,
      actorRole: tokenRow.role,
      action: 'PASSWORD_RECOVERY_COMPLETED',
      targetType: tokenRow.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN_ACCOUNT' : 'ADMIN_ACCOUNT',
      targetId: tokenRow.account_id,
      metadata: { sessionsInvalidated: true },
    });
  });
}

// ---------------- Dynamic Store Management Operations ----------------

export async function getAllStores(includeInactive: boolean = false): Promise<
  Array<
    StoreInfo & {
      quotationCount: number;
      totalValue: number;
      salesPersonCount: number;
      assignedAdmins: Array<{ id: string; username: string; fullName: string }>;
    }
  >
> {
  const exec = await ensureDbReady();
  const rows = await exec.queryAll<any>(
    includeInactive
      ? 'SELECT * FROM stores ORDER BY created_at ASC, name ASC'
      : 'SELECT * FROM stores WHERE is_active = 1 ORDER BY created_at ASC, name ASC'
  );

  const quoteStatsRows = await exec.queryAll<{ store_id: string; cnt: number | string; total_val: number | string }>(
    `SELECT store_id, COUNT(*) as cnt, COALESCE(SUM(grand_total), 0) as total_val
     FROM quotations WHERE store_id IS NOT NULL AND needs_store_review = 0 GROUP BY store_id`
  );
  const quoteStatsMap = new Map(quoteStatsRows.map((r) => [r.store_id, r]));

  const spStatsRows = await exec.queryAll<{ store_id: string; cnt: number | string }>(
    'SELECT store_id, COUNT(*) as cnt FROM sales_persons WHERE is_active = 1 GROUP BY store_id'
  );
  const spStatsMap = new Map(spStatsRows.map((r) => [r.store_id, Number(r.cnt || 0)]));

  const adminRows = await exec.queryAll<{ id: string; username: string; full_name: string; store_scope: string }>(
    "SELECT id, username, full_name, store_scope FROM store_accounts WHERE role = 'ADMIN' AND is_active = 1"
  );
  const assignRows = await exec.queryAll<{ admin_id: string; store_id: string }>(
    'SELECT admin_id, store_id FROM admin_store_assignments'
  );

  return rows.map((r) => {
    const qStat = quoteStatsMap.get(r.id);
    const assignedAdmins = adminRows
      .filter(
        (adm) =>
          adm.store_scope === 'ALL' ||
          assignRows.some((asgn) => asgn.admin_id === adm.id && asgn.store_id === r.id)
      )
      .map((adm) => ({ id: adm.id, username: adm.username, fullName: adm.full_name || adm.username }));

    return {
      id: r.id,
      name: r.name,
      address: r.address || '',
      phone: r.phone || '',
      email: r.email || '',
      isActive: r.is_active === 1,
      createdBy: r.created_by || null,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      quotationCount: Number(qStat?.cnt || 0),
      totalValue: Number(qStat?.total_val || 0),
      salesPersonCount: spStatsMap.get(r.id) || 0,
      assignedAdmins,
    };
  });
}

export async function createStoreBySuperAdmin(
  actingSuperAdminId: string,
  input: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    initialUsername?: string;
    initialPassword?: string;
  }
): Promise<StoreInfo> {
  const exec = await ensureDbReady();
  const acting = await exec.queryOne<any>(
    'SELECT id, username, role, is_active FROM store_accounts WHERE id = ?',
    [actingSuperAdminId]
  );
  if (!acting || acting.is_active !== 1 || acting.role !== 'SUPER_ADMIN') {
    throw new AuthPermissionError('Forbidden: Super Admin access required.', 403);
  }

  const cleanName = (input.name || '').trim();
  if (!cleanName || cleanName.length < 2) {
    throw new AuthPermissionError('Store name must be at least 2 characters.', 400);
  }

  const baseSlug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!baseSlug) {
    throw new AuthPermissionError('Store name must contain alphanumeric characters.', 400);
  }

  let candidateId = baseSlug;
  let suffix = 2;
  while (await exec.queryOne('SELECT 1 FROM stores WHERE id = ?', [candidateId])) {
    candidateId = `${baseSlug}_${suffix++}`;
  }

  const nameConflict = await exec.queryOne('SELECT 1 FROM stores WHERE LOWER(name) = LOWER(?)', [cleanName]);
  if (nameConflict) {
    throw new AuthPermissionError(`A store named "${cleanName}" already exists.`, 400);
  }

  let cleanLoginUsername = (input.initialUsername || '').trim().toLowerCase();
  if (input.initialPassword || cleanLoginUsername) {
    if (!cleanLoginUsername) cleanLoginUsername = candidateId;
    if (cleanLoginUsername.length < 3 || !/^[a-z0-9_.-]+$/.test(cleanLoginUsername)) {
      throw new AuthPermissionError('Store username must be >= 3 alphanumeric/._- characters.', 400);
    }
    const userConflict = await exec.queryOne('SELECT 1 FROM store_accounts WHERE LOWER(username) = ?', [
      cleanLoginUsername,
    ]);
    if (userConflict) {
      throw new AuthPermissionError(`Username "${cleanLoginUsername}" is already in use.`, 400);
    }
    const pwErr = validatePasswordStrength(input.initialPassword || '');
    if (pwErr) {
      throw new AuthPermissionError(pwErr, 400);
    }
  }

  const now = new Date().toISOString();
  await withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO stores (id, name, address, phone, email, is_active, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [
        candidateId,
        cleanName,
        (input.address || '').trim(),
        (input.phone || '').trim(),
        (input.email || '').trim(),
        acting.id,
        now,
        now,
      ]
    );

    if (cleanLoginUsername && input.initialPassword) {
      await tx.execute(
        `INSERT INTO store_accounts (
          id, username, role, store_id, store_name, password_hash, is_active, token_version,
          full_name, store_scope, permissions, created_by, created_at, updated_at
        ) VALUES (?, ?, 'STORE', ?, ?, ?, 1, 1, ?, 'ASSIGNED', '[]', ?, ?, ?)`,
        [
          candidateId,
          cleanLoginUsername,
          candidateId,
          cleanName,
          hashPassword(input.initialPassword),
          cleanName,
          acting.id,
          now,
          now,
        ]
      );
    }

    await _recordAuditLog(tx, {
      actorId: acting.id,
      actorUsername: acting.username,
      actorRole: acting.role,
      action: 'CREATE_STORE',
      targetType: 'STORE',
      targetId: candidateId,
      metadata: { name: cleanName, storeAccountCreated: !!(cleanLoginUsername && input.initialPassword) },
    });
  });

  return (await resolveDbStore(exec, candidateId))!;
}

export async function updateStoreBySuperAdmin(
  actingSuperAdminId: string,
  storeId: string,
  updates: {
    name?: string;
    address?: string;
    phone?: string;
    email?: string;
    isActive?: boolean;
    assignedAdminIds?: string[];
  }
): Promise<StoreInfo> {
  const exec = await ensureDbReady();
  const acting = await exec.queryOne<any>(
    'SELECT id, username, role, is_active FROM store_accounts WHERE id = ?',
    [actingSuperAdminId]
  );
  if (!acting || acting.is_active !== 1 || acting.role !== 'SUPER_ADMIN') {
    throw new AuthPermissionError('Forbidden: Super Admin access required.', 403);
  }

  const existing = await exec.queryOne<any>('SELECT * FROM stores WHERE id = ?', [storeId]);
  if (!existing) {
    throw new AuthPermissionError('Store not found.', 404);
  }

  const nextName = updates.name !== undefined ? updates.name.trim() : existing.name;
  if (!nextName || nextName.length < 2) {
    throw new AuthPermissionError('Store name must be at least 2 characters.', 400);
  }
  const conflict = await exec.queryOne('SELECT id FROM stores WHERE LOWER(name) = LOWER(?) AND id != ?', [
    nextName,
    storeId,
  ]);
  if (conflict) {
    throw new AuthPermissionError(`Another store already uses the name "${nextName}".`, 400);
  }

  const nextAddress = updates.address !== undefined ? updates.address.trim() : existing.address || '';
  const nextPhone = updates.phone !== undefined ? updates.phone.trim() : existing.phone || '';
  const nextEmail = updates.email !== undefined ? updates.email.trim() : existing.email || '';
  const nextActive = updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : existing.is_active;
  const now = new Date().toISOString();

  await withTransaction(async (tx) => {
    await tx.execute(
      'UPDATE stores SET name = ?, address = ?, phone = ?, email = ?, is_active = ?, updated_at = ? WHERE id = ?',
      [nextName, nextAddress, nextPhone, nextEmail, nextActive, now, storeId]
    );

    await tx.execute(
      "UPDATE store_accounts SET store_name = ?, updated_at = ? WHERE store_id = ? AND role = 'STORE'",
      [nextName, now, storeId]
    );

    if (updates.isActive === false) {
      await tx.execute(
        "UPDATE store_accounts SET token_version = token_version + 1, updated_at = ? WHERE store_id = ? AND role = 'STORE'",
        [now, storeId]
      );
    }

    if (Array.isArray(updates.assignedAdminIds)) {
      await tx.execute('DELETE FROM admin_store_assignments WHERE store_id = ?', [storeId]);
      for (const admId of updates.assignedAdminIds) {
        const adm = await tx.queryOne<any>(
          "SELECT id, store_scope FROM store_accounts WHERE id = ? AND role = 'ADMIN'",
          [admId]
        );
        if (adm) {
          await tx.execute(
            `INSERT INTO admin_store_assignments (admin_id, store_id, assigned_by, created_at)
             VALUES (?, ?, ?, ?) ON CONFLICT (admin_id, store_id) DO NOTHING`,
            [adm.id, storeId, acting.id, now]
          );
        }
      }
    }

    await _recordAuditLog(tx, {
      actorId: acting.id,
      actorUsername: acting.username,
      actorRole: acting.role,
      action: 'UPDATE_STORE',
      targetType: 'STORE',
      targetId: storeId,
      metadata: {
        name: nextName,
        isActive: nextActive === 1,
        assignedAdminIds: updates.assignedAdminIds,
      },
    });
  });

  return (await resolveDbStore(exec, storeId))!;
}

// ---------------- Store-Specific Sales Persons Operations ----------------

export async function getSalesPersonsByStore(
  storeId?: StoreId | null,
  includeInactive: boolean = false
): Promise<SalesPerson[]> {
  const exec = await ensureDbReady();
  const activeCond = includeInactive ? '' : 'AND is_active = 1';
  const rows = storeId
    ? await exec.queryAll<any>(
        `SELECT * FROM sales_persons WHERE store_id = ? ${activeCond} ORDER BY LOWER(name) ASC`,
        [storeId]
      )
    : await exec.queryAll<any>(
        `SELECT * FROM sales_persons ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY store_id ASC, LOWER(name) ASC`
      );

  return rows.map((r) => ({
    id: r.id,
    storeId: r.store_id as StoreId,
    name: r.name,
    phone: r.phone || '',
    email: r.email || '',
    isActive: r.is_active === 1,
    createdAt: r.created_at,
  }));
}

export async function getAllSalesPersonsWithPerformance(): Promise<
  Array<
    SalesPerson & {
      storeName: string;
      quotationCount: number;
      totalValue: number;
      orderTakenCount: number;
    }
  >
> {
  const exec = await ensureDbReady();
  const rows = await exec.queryAll<any>(
    `SELECT sp.*, COALESCE(s.name, sp.store_id) as store_name
     FROM sales_persons sp
     LEFT JOIN stores s ON s.id = sp.store_id
     ORDER BY s.name ASC, LOWER(sp.name) ASC`
  );

  const perfRows = await exec.queryAll<{
    store_id: string;
    sp_key: string;
    cnt: number | string;
    total_val: number | string;
    order_cnt: number | string;
  }>(
    `SELECT store_id, LOWER(TRIM(sales_person_name)) as sp_key,
            COUNT(*) as cnt,
            COALESCE(SUM(grand_total), 0) as total_val,
            SUM(CASE WHEN status = 'Order Taken' THEN 1 ELSE 0 END) as order_cnt
     FROM quotations
     WHERE sales_person_name IS NOT NULL AND TRIM(sales_person_name) != ''
     GROUP BY store_id, LOWER(TRIM(sales_person_name))`
  );

  const perfMap = new Map(perfRows.map((p) => [`${p.store_id}::${p.sp_key}`, p]));

  return rows.map((r) => {
    const key = `${r.store_id}::${(r.name || '').trim().toLowerCase()}`;
    const perf = perfMap.get(key);
    return {
      id: r.id,
      storeId: r.store_id as StoreId,
      storeName: r.store_name || r.store_id,
      name: r.name,
      phone: r.phone || '',
      email: r.email || '',
      isActive: r.is_active === 1,
      createdAt: r.created_at,
      quotationCount: Number(perf?.cnt || 0),
      totalValue: Number(perf?.total_val || 0),
      orderTakenCount: Number(perf?.order_cnt || 0),
    };
  });
}

export async function isValidSalesPersonForStore(storeId: StoreId, name: string): Promise<boolean> {
  const cleanName = (name || '').trim();
  if (!cleanName) return false;
  const exec = await ensureDbReady();
  const row = await exec.queryOne(
    'SELECT 1 FROM sales_persons WHERE store_id = ? AND is_active = 1 AND LOWER(TRIM(name)) = LOWER(TRIM(?))',
    [storeId, cleanName]
  );
  return !!row;
}

export async function createSalesPerson(
  storeId: StoreId,
  name: string,
  opts?: { phone?: string; email?: string }
): Promise<SalesPerson> {
  const exec = await ensureDbReady();
  const resolved = await resolveDbStore(exec, storeId);
  if (!resolved) {
    throw new Error('Invalid store.');
  }
  const cleanName = (name || '').trim();
  if (!cleanName) {
    throw new Error('Sales person name is required.');
  }
  const cleanPhone = (opts?.phone || '').trim();
  const cleanEmail = (opts?.email || '').trim();
  const existing = await exec.queryOne<any>(
    'SELECT * FROM sales_persons WHERE store_id = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?))',
    [resolved.id, cleanName]
  );

  if (existing) {
    await exec.execute(
      'UPDATE sales_persons SET is_active = 1, name = ?, phone = ?, email = ? WHERE id = ?',
      [cleanName, cleanPhone || existing.phone || '', cleanEmail || existing.email || '', existing.id]
    );
    return {
      id: existing.id,
      storeId: existing.store_id as StoreId,
      name: cleanName,
      phone: cleanPhone || existing.phone || '',
      email: cleanEmail || existing.email || '',
      isActive: true,
      createdAt: existing.created_at,
    };
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  await exec.execute(
    'INSERT INTO sales_persons (id, store_id, name, phone, email, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    [id, resolved.id, cleanName, cleanPhone, cleanEmail, now]
  );

  return {
    id,
    storeId: resolved.id,
    name: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    isActive: true,
    createdAt: now,
  };
}

export async function updateSalesPersonBySuperAdmin(
  actingSuperAdminId: string,
  spId: string,
  updates: {
    name?: string;
    phone?: string;
    email?: string;
    storeId?: string;
    isActive?: boolean;
  }
): Promise<SalesPerson> {
  const exec = await ensureDbReady();
  const acting = await exec.queryOne<any>(
    'SELECT id, username, role, is_active FROM store_accounts WHERE id = ?',
    [actingSuperAdminId]
  );
  if (!acting || acting.is_active !== 1 || acting.role !== 'SUPER_ADMIN') {
    throw new AuthPermissionError('Forbidden: Super Admin access required.', 403);
  }

  const existing = await exec.queryOne<any>('SELECT * FROM sales_persons WHERE id = ?', [spId]);
  if (!existing) {
    throw new AuthPermissionError('Sales person not found.', 404);
  }

  let nextStoreId = existing.store_id;
  if (updates.storeId !== undefined) {
    const resolved = await resolveDbStore(exec, updates.storeId);
    if (!resolved) {
      throw new AuthPermissionError('Target store not found.', 400);
    }
    nextStoreId = resolved.id;
  }

  const nextName = updates.name !== undefined ? updates.name.trim() : existing.name;
  if (!nextName) {
    throw new AuthPermissionError('Sales person name cannot be empty.', 400);
  }

  const conflict = await exec.queryOne(
    'SELECT id FROM sales_persons WHERE store_id = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?)) AND id != ?',
    [nextStoreId, nextName, spId]
  );
  if (conflict) {
    throw new AuthPermissionError(`A sales person named "${nextName}" already exists in that store.`, 400);
  }

  const nextPhone = updates.phone !== undefined ? updates.phone.trim() : existing.phone || '';
  const nextEmail = updates.email !== undefined ? updates.email.trim() : existing.email || '';
  const nextActive = updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : existing.is_active;

  await exec.execute(
    'UPDATE sales_persons SET name = ?, phone = ?, email = ?, store_id = ?, is_active = ? WHERE id = ?',
    [nextName, nextPhone, nextEmail, nextStoreId, nextActive, spId]
  );

  await _recordAuditLog(exec, {
    actorId: acting.id,
    actorUsername: acting.username,
    actorRole: acting.role,
    action: 'UPDATE_SALES_PERSON',
    targetType: 'SALES_PERSON',
    targetId: spId,
    metadata: { name: nextName, storeId: nextStoreId, isActive: nextActive === 1 },
  });

  return {
    id: existing.id,
    storeId: nextStoreId,
    name: nextName,
    phone: nextPhone,
    email: nextEmail,
    isActive: nextActive === 1,
    createdAt: existing.created_at,
  };
}

export async function deleteSalesPerson(id: string): Promise<boolean> {
  const exec = await ensureDbReady();
  const res = await exec.execute('UPDATE sales_persons SET is_active = 0 WHERE id = ?', [id]);
  return res.changes > 0;
}

export async function getSalesPersonRowById(
  id: string
): Promise<{ id: string; store_id: string; name: string } | undefined> {
  const exec = await ensureDbReady();
  return exec.queryOne<{ id: string; store_id: string; name: string }>(
    'SELECT id, store_id, name FROM sales_persons WHERE id = ?',
    [id]
  );
}

export async function getSystemOverviewStats() {
  const exec = await ensureDbReady();
  const stores = await getAllStores(true);
  const accounts = await getAllStoreAccounts();
  const adminAccounts = accounts.filter((a) => a.role === 'ADMIN');
  const storeAccounts = accounts.filter((a) => a.role === 'STORE');
  const spCounts = await exec.queryOne<{ total: number | string; active: number | string | null }>(
    'SELECT COUNT(*) as total, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active FROM sales_persons'
  );
  const quoteTotals = await exec.queryOne<{ total: number | string; total_val: number | string }>(
    'SELECT COUNT(*) as total, COALESCE(SUM(grand_total), 0) as total_val FROM quotations'
  );

  return {
    totalStores: stores.length,
    activeStores: stores.filter((s) => s.isActive !== false).length,
    inactiveStores: stores.filter((s) => s.isActive === false).length,
    totalAdmins: adminAccounts.length,
    activeAdmins: adminAccounts.filter((a) => a.isActive).length,
    inactiveAdmins: adminAccounts.filter((a) => !a.isActive).length,
    totalStoreAccounts: storeAccounts.length,
    activeStoreAccounts: storeAccounts.filter((a) => a.isActive).length,
    inactiveStoreAccounts: storeAccounts.filter((a) => !a.isActive).length,
    totalSalesPersons: Number(spCounts?.total || 0),
    activeSalesPersons: Number(spCounts?.active || 0),
    totalQuotations: Number(quoteTotals?.total || 0),
    totalQuotationValue: Number(quoteTotals?.total_val || 0),
    storeStats: stores.map((s) => ({
      storeId: s.id,
      storeName: s.name,
      isActive: s.isActive !== false,
      quotationCount: s.quotationCount,
      totalValue: s.totalValue,
      salesPersonCount: s.salesPersonCount,
      assignedAdmins: s.assignedAdmins,
    })),
    recentActivity: await getAuditLogs({ limit: 20 }),
  };
}
