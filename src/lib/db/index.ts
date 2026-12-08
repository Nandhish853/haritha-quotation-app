import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import {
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
import crypto from 'crypto';

export function normalizeQuotationStatus(raw?: string | null): QuotationStatus {
  const trimmed = (raw || '').trim();
  if ((QUOTATION_STATUS_OPTIONS as readonly string[]).includes(trimmed)) {
    return trimmed as QuotationStatus;
  }
  return 'New Quotation Shared';
}

function getDbDir(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return '/tmp';
  }
  const localDir = path.join(process.cwd(), 'data');
  try {
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    return localDir;
  } catch {
    return '/tmp';
  }
}

const DB_DIR = getDbDir();
const DB_PATH = path.join(DB_DIR, 'haritha.db');
let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    initSchema(db);
  }
  return db;
}

function initSchema(database: Database.Database) {
  // Settings table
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

  // Column migrations if adding to existing database
  try { database.exec("ALTER TABLE settings ADD COLUMN account_name TEXT DEFAULT 'HARITHA ENTERPRISES';"); } catch(e) {}
  try { database.exec("ALTER TABLE settings ADD COLUMN swift_code TEXT DEFAULT 'IDFBINBBMUM';"); } catch(e) {}

  // Initialize default settings if missing
  const defaultNotesJson = JSON.stringify([
    "Goods once sold will not be taken back or exchanged.",
    "Our responsibility ceases with the delivery of the product.",
    "100% Payment should be made in the name of HARITHA ENTERPRISES by payer's a/c cheque / DD, Also NEFT & online Transfer can be done directly to our current acc",
    "Delivery of the products will be given to ground floor only.",
    "For buildings where the service lift / escalator is not available and manual lifting is required labour charges of Rs 250/- per floor per appliances after ground floor shall be paid by the customer.",
    "Prices may vary from time to time , subjected to billing date .",
    "Subjected to Bangalore jurisdiction",
    "Transportation Extra",
    "Quotation valid for 7days only",
    "This quotation is auto-generated through our website. In case of any technical errors or discrepancies, kindly report them to the store. We regret the inconvenience and appreciate your understanding"
  ]);

  const existingSettings = database.prepare('SELECT id FROM settings WHERE id = 1').get();
  if (!existingSettings) {
    database.prepare(`
      INSERT INTO settings (
        id, company_name, tagline, address, phone, email, gst_number,
        bank_name, account_name, account_number, ifsc_code, swift_code, branch, upi_id,
        default_notes
      ) VALUES (1, 'HARITHA ENTERPRISES', '', '', '', '', '', 'IDFC FIRST', 'HARITHA ENTERPRISES', '10240352737', 'IDFB0080153', 'IDFBINBBMUM', 'Whitefield Branch', '', ?)
    `).run(defaultNotesJson);
  } else {
    database.prepare(`
      UPDATE settings SET
        bank_name = 'IDFC FIRST',
        account_name = 'HARITHA ENTERPRISES',
        account_number = '10240352737',
        ifsc_code = 'IDFB0080153',
        swift_code = 'IDFBINBBMUM',
        branch = 'Whitefield Branch',
        default_notes = ?
      WHERE id = 1
    `).run(defaultNotesJson);
  }

  // Product Cache Table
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
  `);

  // Quotations Table (With Store, Sales Person, Created By, Reference Architect, Next Follow-Up Date)
  database.exec(`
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

  // Migrations for new columns on existing databases
  try { database.exec("ALTER TABLE quotations ADD COLUMN store TEXT DEFAULT '';"); } catch(e) {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN store_id TEXT;"); } catch(e) {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN needs_store_review INTEGER NOT NULL DEFAULT 0;"); } catch(e) {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN sales_person_name TEXT DEFAULT '';"); } catch(e) {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN quotation_created_by TEXT DEFAULT '';"); } catch(e) {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN reference_architect_name TEXT DEFAULT '';"); } catch(e) {}
  try { database.exec("ALTER TABLE quotations ADD COLUMN next_follow_up_date TEXT DEFAULT '';"); } catch(e) {}

  // Quotation Items Table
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
  `);

  // Store Accounts Table (Per-Store Login & Admin Access)
  database.exec(`
    CREATE TABLE IF NOT EXISTS store_accounts (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('STORE', 'ADMIN')),
      store_id TEXT,
      store_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 1,
      recovery_email TEXT,
      recovery_key_hash TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  try { database.exec("ALTER TABLE store_accounts ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;"); } catch(e) {}
  try { database.exec("ALTER TABLE store_accounts ADD COLUMN recovery_email TEXT;"); } catch(e) {}
  try { database.exec("ALTER TABLE store_accounts ADD COLUMN recovery_key_hash TEXT;"); } catch(e) {}

  // Single-Use Time-Limited Admin Recovery Tokens Table (Stores SHA-256 token hashes only)
  database.exec(`
    CREATE TABLE IF NOT EXISTS admin_recovery_tokens (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES store_accounts (id) ON DELETE CASCADE
    );
  `);

  // Rate Limiting Table for Recovery & Sensitive Auth Operations
  database.exec(`
    CREATE TABLE IF NOT EXISTS auth_rate_limits (
      rate_key TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 0,
      window_start TEXT NOT NULL,
      blocked_until TEXT
    );
  `);

  // Store-Specific Sales Persons Table
  database.exec(`
    CREATE TABLE IF NOT EXISTS sales_persons (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE(store_id, name)
    );
  `);

  // Indexes for strict store isolation & fast queries
  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_quotations_store_id ON quotations(store_id);
    CREATE INDEX IF NOT EXISTS idx_sales_persons_store_id ON sales_persons(store_id);
  `);

  runSafeMigrations(database);
}

/**
 * Safely migrates existing quotations to canonical store_ids (without guessing unknown stores),
 * seeds missing store/admin accounts, and populates store-specific sales persons.
 */
export function runSafeMigrations(database: Database.Database = getDb()): void {
  const now = new Date().toISOString();

  // Ensure new auth/recovery columns exist even on pre-migration databases
  try { database.exec('ALTER TABLE store_accounts ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;'); } catch {}
  try { database.exec('ALTER TABLE store_accounts ADD COLUMN recovery_email TEXT;'); } catch {}
  try { database.exec('ALTER TABLE store_accounts ADD COLUMN recovery_key_hash TEXT;'); } catch {}

  const migrationTx = database.transaction(() => {
    // 1. Migrate quotations to canonical store_id without guessing unidentifiable stores
    const rows = database
      .prepare('SELECT id, store, store_id, needs_store_review FROM quotations')
      .all() as Array<{
        id: string;
        store: string | null;
        store_id: string | null;
        needs_store_review: number | null;
      }>;

    const updateStoreStmt = database.prepare(
      'UPDATE quotations SET store_id = ?, store = ?, needs_store_review = ? WHERE id = ?'
    );

    for (const row of rows) {
      const resolved = resolveCanonicalStore(row.store_id || row.store);
      if (resolved) {
        if (
          row.store_id !== resolved.id ||
          row.store !== resolved.name ||
          row.needs_store_review !== 0
        ) {
          updateStoreStmt.run(resolved.id, resolved.name, 0, row.id);
        }
      } else {
        if (row.store_id !== null || row.needs_store_review !== 1) {
          updateStoreStmt.run(null, row.store || '', 1, row.id);
        }
      }
    }

    // 2. Seed per-store accounts + admin account if missing
    const accountExists = database.prepare('SELECT id, recovery_email FROM store_accounts WHERE id = ?');
    const insertAccount = database.prepare(`
      INSERT INTO store_accounts (id, username, role, store_id, store_name, password_hash, is_active, token_version, recovery_email, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?)
    `);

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
        now,
        now
      );
    } else if (envRecoveryEmail && !existingAdmin.recovery_email) {
      database
        .prepare('UPDATE store_accounts SET recovery_email = ? WHERE id = ?')
        .run(envRecoveryEmail, 'admin');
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
          now,
          now
        );
      }
    }

    // 3. Migrate historical store-specific sales persons from quotations
    const existingSpRows = database
      .prepare('SELECT store_id, name FROM sales_persons')
      .all() as Array<{ store_id: string; name: string }>;
    const existingSpKeys = new Set<string>(
      existingSpRows.map((sp) => `${sp.store_id}::${sp.name.trim().toLowerCase()}`)
    );

    const historicalSps = database
      .prepare(`
        SELECT DISTINCT store_id, TRIM(sales_person_name) as sp_name
        FROM quotations
        WHERE store_id IS NOT NULL
          AND needs_store_review = 0
          AND sales_person_name IS NOT NULL
          AND TRIM(sales_person_name) != ''
      `)
      .all() as Array<{ store_id: string; sp_name: string }>;

    const insertSpStmt = database.prepare(`
      INSERT INTO sales_persons (id, store_id, name, is_active, created_at)
      VALUES (?, ?, ?, 1, ?)
    `);

    for (const h of historicalSps) {
      const store = resolveCanonicalStore(h.store_id);
      if (!store) continue;
      const cleanName = h.sp_name.trim();
      const key = `${store.id}::${cleanName.toLowerCase()}`;
      if (!existingSpKeys.has(key)) {
        existingSpKeys.add(key);
        insertSpStmt.run(randomUUID(), store.id, cleanName, now);
      }
    }

    // 4. Ensure every store has distinct starter sales persons if none exist yet
    const starterSalesPersons: Record<StoreId, string[]> = {
      whitefield: ['Nandish', 'Ravi'],
      battarahalli: ['Kiran Kumar', 'Praveen B'],
      basavanagudi: ['Raghavendra M', 'Deepak S'],
      hoskote: ['Mahesh G', 'Venkatesh R'],
      kolar: ['Santosh K', 'Harish N'],
    };

    const countByStoreStmt = database.prepare(
      'SELECT COUNT(*) as cnt FROM sales_persons WHERE store_id = ? AND is_active = 1'
    );

    for (const s of HARITHA_STORES) {
      const countRow = countByStoreStmt.get(s.id) as { cnt: number };
      if ((countRow?.cnt || 0) === 0) {
        for (const spName of starterSalesPersons[s.id]) {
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

// ---------------- Helper Database Operations ----------------

export function getSettings(): DealershipSettings {
  const database = getDb();
  const row = database.prepare('SELECT * FROM settings WHERE id = 1').get() as any;
  if (!row) {
    throw new Error('Settings not initialized');
  }

  let notes: string[] = [];
  try {
    notes = JSON.parse(row.default_notes);
  } catch (e) {
    notes = [
      "Goods once sold will not be taken back or exchanged.",
      "Our responsibility ceases with delivery of the product.",
      "100% payment should be made in the name of HARITHA ENTERPRISES by payer's A/C cheque / DD / NEFT."
    ];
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
    nextSequence: row.next_sequence || 1,
    defaultDiscount: row.default_discount || 25,
    defaultNotes: notes,
    defaultPaymentTerms: row.default_payment_terms || '',
  };
}

export function updateSettings(settings: Partial<DealershipSettings>): DealershipSettings {
  const database = getDb();
  const current = getSettings();
  const merged = { ...current, ...settings };

  database.prepare(`
    UPDATE settings SET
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
    WHERE id = 1
  `).run(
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
    merged.defaultPaymentTerms
  );

  return merged;
}

export function getNextQuotationNumber(): string {
  const database = getDb();
  const row = database.prepare('SELECT quotation_prefix, next_sequence FROM settings WHERE id = 1').get() as any;
  const prefix = row?.quotation_prefix || 'HE-2026-';
  let seq = row?.next_sequence || 1;

  // Ensure sequence never collides with an existing quotation_number
  while (true) {
    const candidate = `${prefix}${String(seq).padStart(4, '0')}`;
    const exists = database.prepare('SELECT 1 FROM quotations WHERE quotation_number = ?').get(candidate);
    if (!exists) {
      if (seq !== (row?.next_sequence || 1)) {
        database.prepare('UPDATE settings SET next_sequence = ? WHERE id = 1').run(seq);
      }
      return candidate;
    }
    seq += 1;
  }
}

export function incrementQuotationSequence(): void {
  const database = getDb();
  database.prepare('UPDATE settings SET next_sequence = next_sequence + 1 WHERE id = 1').run();
}

export function getCachedProduct(model: string): OfficialProduct | null {
  const database = getDb();
  const row = database.prepare('SELECT * FROM product_cache WHERE UPPER(model) = UPPER(?)').get(model) as any;
  if (!row) return null;

  let specs: string[] = [];
  let allImages: string[] = [];
  try {
    specs = JSON.parse(row.specifications || '[]');
  } catch (e) {}
  try {
    allImages = JSON.parse(row.all_images || '[]');
  } catch (e) {}

  return {
    brand: row.brand,
    model: row.model,
    category: row.category,
    productName: row.product_name,
    description: row.description || '',
    specifications: specs,
    mrp: row.mrp,
    imageUrl: row.image_url || '',
    allImages,
    officialUrl: row.official_url || '',
    source: row.source || '',
    lastUpdated: row.last_updated,
    isManualEntry: false,
    confidence: 100,
  };
}

export function getAllCachedProducts(): OfficialProduct[] {
  const database = getDb();
  const rows = database.prepare('SELECT * FROM product_cache ORDER BY last_updated DESC').all() as any[];
  return rows.map((row) => {
    let specs: string[] = [];
    let allImages: string[] = [];
    try {
      specs = JSON.parse(row.specifications || '[]');
    } catch (e) {}
    try {
      allImages = JSON.parse(row.all_images || '[]');
    } catch (e) {}

    return {
      brand: row.brand,
      model: row.model,
      category: row.category,
      productName: row.product_name,
      description: row.description || '',
      specifications: specs,
      mrp: row.mrp,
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

export function saveCachedProduct(product: OfficialProduct): void {
  const database = getDb();
  database.prepare(`
    INSERT INTO product_cache (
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
      last_updated = excluded.last_updated
  `).run(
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
    product.lastUpdated || new Date().toISOString()
  );
}

export function createQuotation(quotation: Quotation): Quotation {
  const database = getDb();
  const resolvedStore = resolveCanonicalStore(
    quotation.storeId || quotation.store || quotation.customer.store
  );
  if (!resolvedStore) {
    throw new Error('A valid Haritha Enterprises store is required to create a quotation.');
  }
  const selectedStoreId = resolvedStore.id;
  const selectedStore = resolvedStore.name;
  const salesPersonName = (quotation.salesPersonName ?? quotation.customer.salesPersonName ?? '').trim();
  const quotationCreatedBy = (quotation.quotationCreatedBy ?? quotation.customer.quotationCreatedBy ?? '').trim();
  const referenceArchitectName = (quotation.referenceArchitectName ?? quotation.customer.referenceArchitectName ?? '').trim();
  const nextFollowUpDate = (quotation.nextFollowUpDate ?? quotation.customer.nextFollowUpDate ?? '').trim();

  const normalizedStatus = normalizeQuotationStatus(quotation.status);

  const savedItems: QuotationItem[] = [];
  const createTx = database.transaction(() => {
    database.prepare(`
      INSERT INTO quotations (
        id, quotation_number, quotation_date, store, store_id, needs_store_review,
        sales_person_name, quotation_created_by, reference_architect_name, next_follow_up_date,
        customer_name, customer_phone, customer_email, customer_address,
        total_qty, total_mrp, total_discount, grand_total, notes, bank_details, company_info, created_at, updated_at, status
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      quotation.id,
      quotation.quotationNumber,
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
      normalizedStatus
    );

    const insertItem = database.prepare(`
      INSERT INTO quotation_items (
        id, quotation_id, sl_no, brand, category, model, product_name, image_url, specifications,
        qty, mrp, discount_type, discount_value, discount_amount, best_price, total_price, is_manual_override,
        official_url, is_manual_entry
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const itemExistsStmt = database.prepare('SELECT 1 FROM quotation_items WHERE id = ?');
    const seenItemIds = new Set<string>();

    for (let idx = 0; idx < quotation.items.length; idx++) {
      const item = quotation.items[idx];
      let uniqueItemId = (item.id || '').trim();
      if (!uniqueItemId || seenItemIds.has(uniqueItemId) || itemExistsStmt.get(uniqueItemId)) {
        uniqueItemId = randomUUID();
      }
      seenItemIds.add(uniqueItemId);

      const savedItem: QuotationItem = {
        ...item,
        id: uniqueItemId,
        slNo: idx + 1,
      };
      savedItems.push(savedItem);

      insertItem.run(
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
        savedItem.isManualEntry ? 1 : 0
      );
    }

    incrementQuotationSequence();
  });

  createTx();
  return {
    ...quotation,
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

function mapRowToQuotation(database: Database.Database, row: any): Quotation {
  const itemRows = database.prepare('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY sl_no ASC').all(row.id) as any[];

  const items: QuotationItem[] = itemRows.map((it) => {
    let specs: string[] = [];
    try {
      specs = JSON.parse(it.specifications || '[]');
    } catch (e) {}

    return {
      id: it.id,
      slNo: it.sl_no,
      brand: it.brand as any,
      category: it.category,
      model: it.model,
      productName: it.product_name,
      imageUrl: it.image_url,
      specifications: specs,
      qty: it.qty,
      mrp: it.mrp,
      discountType: it.discount_type as any,
      discountValue: it.discount_value,
      discountAmount: it.discount_amount,
      bestPrice: it.best_price,
      totalPrice: it.total_price,
      isManualOverride: it.is_manual_override === 1,
      officialUrl: it.official_url,
      isManualEntry: it.is_manual_entry === 1,
    };
  });

  const resolvedStore = resolveCanonicalStore(row.store_id || row.store);
  const storeId = resolvedStore ? resolvedStore.id : (row.store_id || null);
  const store = resolvedStore ? resolvedStore.name : (row.store || '');
  const needsStoreReview = row.needs_store_review === 1 || !resolvedStore;
  const salesPersonName = row.sales_person_name || '';
  const quotationCreatedBy = row.quotation_created_by || '';
  const referenceArchitectName = row.reference_architect_name || '';
  const nextFollowUpDate = row.next_follow_up_date || '';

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
    totalQty: row.total_qty,
    totalMrp: row.total_mrp,
    totalDiscount: row.total_discount,
    grandTotal: row.grand_total,
    notes: JSON.parse(row.notes || '[]'),
    bankDetails: JSON.parse(row.bank_details || '{}'),
    companyInfo: JSON.parse(row.company_info || '{}'),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    status: normalizeQuotationStatus(row.status),
  };
}

export function getQuotationById(id: string): Quotation | null {
  const database = getDb();
  const row = database.prepare('SELECT * FROM quotations WHERE id = ?').get(id) as any;
  if (!row) return null;
  return mapRowToQuotation(database, row);
}

export function getAllQuotations(
  query?: string,
  salesPerson?: string,
  filter?: { storeId?: StoreId | null; needsReviewOnly?: boolean }
): Quotation[] {
  const database = getDb();
  const conditions: string[] = [];
  const params: any[] = [];
  let joinItems = false;

  if (filter?.storeId) {
    conditions.push(`q.store_id = ? AND q.needs_store_review = 0`);
    params.push(filter.storeId);
  } else if (filter?.needsReviewOnly) {
    conditions.push(`q.needs_store_review = 1`);
  }

  if (query && query.trim()) {
    const q = `%${query.trim()}%`;
    joinItems = true;
    conditions.push(`(
      q.quotation_number LIKE ?
      OR q.customer_name LIKE ?
      OR q.store LIKE ?
      OR q.sales_person_name LIKE ?
      OR q.quotation_created_by LIKE ?
      OR q.reference_architect_name LIKE ?
      OR qi.model LIKE ?
      OR qi.product_name LIKE ?
    )`);
    params.push(q, q, q, q, q, q, q, q);
  }

  if (salesPerson !== undefined && salesPerson.trim() !== '') {
    if (salesPerson === '__UNASSIGNED__') {
      conditions.push(`(q.sales_person_name IS NULL OR TRIM(q.sales_person_name) = '')`);
    } else {
      conditions.push(`LOWER(TRIM(q.sales_person_name)) = LOWER(TRIM(?))`);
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

  const rows = database.prepare(sql).all(...params) as any[];
  return rows.map((row) => mapRowToQuotation(database, row));
}

export function duplicateQuotation(id: string): Quotation | null {
  const original = getQuotationById(id);
  if (!original) return null;

  const newQuotationNumber = getNextQuotationNumber();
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

export function updateQuotationStatus(id: string, status: QuotationStatus): Quotation | null {
  if (!(QUOTATION_STATUS_OPTIONS as readonly string[]).includes(status)) {
    throw new Error(`Invalid quotation status: ${status}`);
  }
  const database = getDb();
  const existing = database.prepare('SELECT id FROM quotations WHERE id = ?').get(id);
  if (!existing) return null;

  database
    .prepare('UPDATE quotations SET status = ?, updated_at = ? WHERE id = ?')
    .run(status, new Date().toISOString(), id);

  return getQuotationById(id);
}

export function hasMultipleQuotationsForCustomer(customerName: string): boolean {
  const trimmed = (customerName || '').trim();
  if (!trimmed) return false;
  const database = getDb();
  const row = database
    .prepare('SELECT COUNT(*) as cnt FROM quotations WHERE LOWER(TRIM(customer_name)) = LOWER(TRIM(?))')
    .get(trimmed) as { cnt: number } | undefined;
  return (row?.cnt || 0) > 1;
}

export function assignQuotationStore(id: string, storeId: StoreId): Quotation | null {
  const resolved = resolveCanonicalStore(storeId);
  if (!resolved) {
    throw new Error(`Invalid target store: ${storeId}`);
  }
  const database = getDb();
  const existing = database.prepare('SELECT id FROM quotations WHERE id = ?').get(id);
  if (!existing) return null;

  database
    .prepare('UPDATE quotations SET store_id = ?, store = ?, needs_store_review = 0, updated_at = ? WHERE id = ?')
    .run(resolved.id, resolved.name, new Date().toISOString(), id);

  return getQuotationById(id);
}

export function deleteQuotation(id: string): boolean {
  const database = getDb();
  const deleteTx = database.transaction(() => {
    database.prepare('DELETE FROM quotation_items WHERE quotation_id = ?').run(id);
    database.prepare('DELETE FROM quotations WHERE id = ?').run(id);
  });
  deleteTx();
  return true;
}

// ---------------- Auth & Store Account Operations ----------------

export class AuthPermissionError extends Error {
  status: number;
  constructor(message: string, status: number = 403) {
    super(message);
    this.status = status;
  }
}

export function authenticateStoreAccount(username: string, password: string): AuthUser | null {
  const cleanUser = (username || '').trim().toLowerCase();
  if (!cleanUser || !password) return null;
  const database = getDb();
  const row = database
    .prepare('SELECT * FROM store_accounts WHERE LOWER(username) = ? AND is_active = 1')
    .get(cleanUser) as any;
  if (!row) return null;

  if (!verifyPassword(password, row.password_hash)) {
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    role: row.role,
    storeId: (row.store_id as StoreId | null) || null,
    storeName: row.store_name,
    tokenVersion: typeof row.token_version === 'number' ? row.token_version : 1,
  };
}

export function getStoreAccountById(id: string): StoreAccountPublic | null {
  const database = getDb();
  const row = database.prepare('SELECT * FROM store_accounts WHERE id = ?').get(id) as any;
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    storeId: (row.store_id as StoreId | null) || null,
    storeName: row.store_name,
    isActive: row.is_active === 1,
    tokenVersion: typeof row.token_version === 'number' ? row.token_version : 1,
    recoveryEmail: row.recovery_email || null,
    hasRecoveryKey: !!row.recovery_key_hash,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getAllStoreAccounts(roleFilter?: 'STORE' | 'ADMIN'): StoreAccountPublic[] {
  const database = getDb();
  const rows = roleFilter
    ? (database
        .prepare('SELECT * FROM store_accounts WHERE role = ? ORDER BY id ASC')
        .all(roleFilter) as any[])
    : (database
        .prepare("SELECT * FROM store_accounts ORDER BY CASE WHEN role = 'ADMIN' THEN 0 ELSE 1 END, id ASC")
        .all() as any[]);
  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    role: row.role,
    storeId: (row.store_id as StoreId | null) || null,
    storeName: row.store_name,
    isActive: row.is_active === 1,
    tokenVersion: typeof row.token_version === 'number' ? row.token_version : 1,
    recoveryEmail: row.recovery_email || null,
    hasRecoveryKey: !!row.recovery_key_hash,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export function updateStoreAccountCredentials(
  accountId: string,
  opts: { newUsername?: string; newPassword?: string }
): StoreAccountPublic {
  const database = getDb();
  const existing = database.prepare('SELECT * FROM store_accounts WHERE id = ?').get(accountId) as any;
  if (!existing) {
    throw new AuthPermissionError('Account not found.', 404);
  }

  const nextUsername = opts.newUsername ? opts.newUsername.trim().toLowerCase() : existing.username;
  if (!nextUsername || nextUsername.length < 3) {
    throw new AuthPermissionError('Username must be at least 3 characters.', 400);
  }
  if (!/^[a-z0-9_.-]+$/.test(nextUsername)) {
    throw new AuthPermissionError('Username may only contain letters, numbers, dots, underscores, or hyphens.', 400);
  }

  const conflict = database
    .prepare('SELECT id FROM store_accounts WHERE LOWER(username) = ? AND id != ?')
    .get(nextUsername, accountId);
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
  database
    .prepare(
      'UPDATE store_accounts SET username = ?, password_hash = ?, token_version = token_version + ?, updated_at = ? WHERE id = ?'
    )
    .run(nextUsername, nextHash, bumpToken ? 1 : 0, now, accountId);

  return getStoreAccountById(accountId)!;
}

/**
 * Allows an authenticated ADMIN to reset credentials ONLY for a STORE account.
 * Strictly blocks resetting any ADMIN account (self or other admin).
 */
export function resetStoreAccountByAdmin(
  actingAdminId: string,
  targetAccountId: string,
  opts: { newUsername?: string; newPassword?: string }
): StoreAccountPublic {
  const database = getDb();
  const actingAdmin = database
    .prepare('SELECT id, role, is_active FROM store_accounts WHERE id = ?')
    .get(actingAdminId) as any;

  if (!actingAdmin || actingAdmin.is_active !== 1 || actingAdmin.role !== 'ADMIN') {
    throw new AuthPermissionError('Forbidden: Administrator access required.', 403);
  }

  const target = database.prepare('SELECT * FROM store_accounts WHERE id = ?').get(targetAccountId) as any;
  if (!target) {
    throw new AuthPermissionError('Target store account not found.', 404);
  }

  if (target.role !== 'STORE') {
    throw new AuthPermissionError(
      'Forbidden: Store credential reset cannot modify ADMIN accounts. Use Change My Password for your own admin account.',
      403
    );
  }

  return updateStoreAccountCredentials(targetAccountId, opts);
}

/**
 * Allows an authenticated ADMIN to change ONLY their own password after verifying currentPassword.
 * Increments token_version to invalidate all prior sessions immediately.
 */
export function changeOwnAdminPassword(
  actingAdminId: string,
  currentPassword: string,
  newPassword: string
): AuthUser {
  const database = getDb();
  const account = database
    .prepare('SELECT * FROM store_accounts WHERE id = ?')
    .get(actingAdminId) as any;

  if (!account || account.is_active !== 1 || account.role !== 'ADMIN') {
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

  const tx = database.transaction(() => {
    database
      .prepare(
        "UPDATE store_accounts SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ? AND role = 'ADMIN'"
      )
      .run(nextHash, now, actingAdminId);
    database
      .prepare('UPDATE admin_recovery_tokens SET used_at = ? WHERE account_id = ? AND used_at IS NULL')
      .run(now, actingAdminId);
  });
  tx();

  const updated = database.prepare('SELECT * FROM store_accounts WHERE id = ?').get(actingAdminId) as any;
  return {
    id: updated.id,
    username: updated.username,
    role: updated.role,
    storeId: (updated.store_id as StoreId | null) || null,
    storeName: updated.store_name,
    tokenVersion: updated.token_version,
  };
}

/**
 * Configures recovery email and optional personal recovery key ONLY for the authenticated ADMIN themselves.
 */
export function updateOwnAdminRecoveryConfig(
  actingAdminId: string,
  opts: { currentPassword: string; recoveryEmail: string; recoveryKey?: string }
): StoreAccountPublic {
  const database = getDb();
  const account = database.prepare('SELECT * FROM store_accounts WHERE id = ?').get(actingAdminId) as any;

  if (!account || account.is_active !== 1 || account.role !== 'ADMIN') {
    throw new AuthPermissionError('Forbidden: Administrator account required.', 403);
  }
  if (!opts.currentPassword || !verifyPassword(opts.currentPassword, account.password_hash)) {
    throw new AuthPermissionError('Current password is incorrect.', 401);
  }

  const cleanEmail = (opts.recoveryEmail || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AuthPermissionError('Please enter a valid recovery email address.', 400);
  }

  const emailConflict = database
    .prepare("SELECT id FROM store_accounts WHERE LOWER(recovery_email) = ? AND id != ? AND role = 'ADMIN'")
    .get(cleanEmail, actingAdminId);
  if (emailConflict) {
    throw new AuthPermissionError('This recovery email is already assigned to another admin account.', 400);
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
  database
    .prepare(
      "UPDATE store_accounts SET recovery_email = ?, recovery_key_hash = ?, updated_at = ? WHERE id = ? AND role = 'ADMIN'"
    )
    .run(cleanEmail, nextRecoveryKeyHash, now, actingAdminId);

  return getStoreAccountById(actingAdminId)!;
}

// ---------------- Rate Limiting & Admin Account Recovery ----------------

export function checkAuthRateLimit(
  rateKey: string,
  maxAttempts: number = 5,
  windowMs: number = 15 * 60 * 1000
): { allowed: boolean; retryAfterSeconds: number } {
  const database = getDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const row = database
    .prepare('SELECT attempts, window_start, blocked_until FROM auth_rate_limits WHERE rate_key = ?')
    .get(rateKey) as { attempts: number; window_start: string; blocked_until: string | null } | undefined;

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
    database
      .prepare(
        `INSERT INTO auth_rate_limits (rate_key, attempts, window_start, blocked_until)
         VALUES (?, 1, ?, NULL)
         ON CONFLICT(rate_key) DO UPDATE SET attempts = 1, window_start = excluded.window_start, blocked_until = NULL`
      )
      .run(rateKey, nowIso);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const nextAttempts = row.attempts + 1;
  if (nextAttempts > maxAttempts) {
    const blockIso = new Date(nowMs + windowMs).toISOString();
    database
      .prepare('UPDATE auth_rate_limits SET attempts = ?, blocked_until = ? WHERE rate_key = ?')
      .run(nextAttempts, blockIso, rateKey);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  database
    .prepare('UPDATE auth_rate_limits SET attempts = ? WHERE rate_key = ?')
    .run(nextAttempts, rateKey);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function clearAuthRateLimit(rateKey: string): void {
  const database = getDb();
  database.prepare('DELETE FROM auth_rate_limits WHERE rate_key = ?').run(rateKey);
}

export function getAdminRecoveryAvailability(): {
  configured: boolean;
  emailDeliveryConfigured: boolean;
  keyVerificationConfigured: boolean;
} {
  const database = getDb();
  const hasEmailDelivery = !!(
    process.env.RESEND_API_KEY?.trim() || process.env.HARITHA_RECOVERY_WEBHOOK_URL?.trim()
  );
  const envKeyConfigured = !!(
    process.env.HARITHA_ADMIN_RECOVERY_KEY?.trim() &&
    process.env.HARITHA_ADMIN_RECOVERY_EMAIL?.trim()
  );
  const dbAdminConfigured = database
    .prepare(
      "SELECT COUNT(*) as cnt FROM store_accounts WHERE role = 'ADMIN' AND is_active = 1 AND recovery_email IS NOT NULL AND TRIM(recovery_email) != '' AND recovery_key_hash IS NOT NULL"
    )
    .get() as { cnt: number };
  const dbEmailOnlyConfigured = database
    .prepare(
      "SELECT COUNT(*) as cnt FROM store_accounts WHERE role = 'ADMIN' AND is_active = 1 AND recovery_email IS NOT NULL AND TRIM(recovery_email) != ''"
    )
    .get() as { cnt: number };

  const keyVerificationConfigured = envKeyConfigured || (dbAdminConfigured?.cnt || 0) > 0;
  const emailConfiguredWithProvider =
    hasEmailDelivery &&
    ((dbEmailOnlyConfigured?.cnt || 0) > 0 || !!process.env.HARITHA_ADMIN_RECOVERY_EMAIL?.trim());

  return {
    configured: keyVerificationConfigured || emailConfiguredWithProvider,
    emailDeliveryConfigured: hasEmailDelivery,
    keyVerificationConfigured,
  };
}

/**
 * Verifies admin recovery identity & ownership strictly against server-side ADMIN records
 * (never STORE accounts, never client-supplied accountId/role).
 * Issues a single-use, 15-minute cryptographic recovery token whose SHA-256 hash is persisted.
 */
export function issueAdminRecoveryToken(opts: {
  recoveryIdentity: string;
  recoverySecret?: string;
  ttlMinutes?: number;
}): { verified: boolean; mode: 'EMAIL' | 'RECOVERY_KEY' | 'NONE'; rawToken?: string; recoveryEmail?: string } {
  const cleanEmail = (opts.recoveryIdentity || '').trim().toLowerCase();
  if (!cleanEmail) {
    return { verified: false, mode: 'NONE' };
  }

  const database = getDb();
  const hasEmailDelivery = !!(
    process.env.RESEND_API_KEY?.trim() || process.env.HARITHA_RECOVERY_WEBHOOK_URL?.trim()
  );
  const envRecoveryEmail = (process.env.HARITHA_ADMIN_RECOVERY_EMAIL || '').trim().toLowerCase();
  const envRecoveryKey = (process.env.HARITHA_ADMIN_RECOVERY_KEY || '').trim();

  // Strictly match ADMIN accounts only by recovery email
  let adminRow = database
    .prepare(
      "SELECT * FROM store_accounts WHERE role = 'ADMIN' AND is_active = 1 AND LOWER(TRIM(recovery_email)) = ?"
    )
    .get(cleanEmail) as any;

  // Fallback ONLY for primary 'admin' if HARITHA_ADMIN_RECOVERY_EMAIL is set in environment
  if (!adminRow && envRecoveryEmail && timingSafeStringEqual(cleanEmail, envRecoveryEmail)) {
    adminRow = database
      .prepare("SELECT * FROM store_accounts WHERE id = 'admin' AND role = 'ADMIN' AND is_active = 1")
      .get() as any;
  }

  if (!adminRow || adminRow.role !== 'ADMIN') {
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
      adminRow.id === 'admin' &&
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

  const tx = database.transaction(() => {
    database
      .prepare('UPDATE admin_recovery_tokens SET used_at = ? WHERE account_id = ? AND used_at IS NULL')
      .run(nowIso, adminRow.id);
    database
      .prepare(
        'INSERT INTO admin_recovery_tokens (id, account_id, token_hash, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)'
      )
      .run(randomUUID(), adminRow.id, tokenHash, expiresIso, nowIso);
  });
  tx();

  return {
    verified: true,
    mode,
    rawToken,
    recoveryEmail: adminRow.recovery_email || envRecoveryEmail || cleanEmail,
  };
}

/**
 * Atomically validates a single-use admin recovery token, updates ONLY the verified ADMIN's password hash,
 * invalidates the token immediately, and increments token_version to revoke all existing sessions for that admin.
 */
export function consumeAdminRecoveryToken(rawToken: string, newPassword: string): void {
  const cleanToken = (rawToken || '').trim();
  if (!cleanToken) {
    throw new AuthPermissionError('Recovery token is required.', 400);
  }

  const pwErr = validatePasswordStrength(newPassword);
  if (pwErr) {
    throw new AuthPermissionError(pwErr, 400);
  }

  const database = getDb();
  const tokenHash = hashRecoveryToken(cleanToken);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const tx = database.transaction(() => {
    const tokenRow = database
      .prepare(
        `SELECT t.id as token_id, t.account_id, t.expires_at, t.used_at, a.role, a.is_active
         FROM admin_recovery_tokens t
         JOIN store_accounts a ON a.id = t.account_id
         WHERE t.token_hash = ?`
      )
      .get(tokenHash) as any;

    if (!tokenRow) {
      throw new AuthPermissionError('Invalid or expired recovery token.', 400);
    }
    if (tokenRow.role !== 'ADMIN' || tokenRow.is_active !== 1) {
      throw new AuthPermissionError('Forbidden: Recovery is restricted to active administrator accounts.', 403);
    }
    if (tokenRow.used_at) {
      throw new AuthPermissionError('This recovery token has already been used.', 400);
    }
    if (new Date(tokenRow.expires_at).getTime() <= nowMs) {
      throw new AuthPermissionError('This recovery token has expired. Please request a new one.', 400);
    }

    const markUsed = database
      .prepare('UPDATE admin_recovery_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL')
      .run(nowIso, tokenRow.token_id);
    if (markUsed.changes !== 1) {
      throw new AuthPermissionError('This recovery token has already been used.', 400);
    }

    database
      .prepare('UPDATE admin_recovery_tokens SET used_at = ? WHERE account_id = ? AND used_at IS NULL')
      .run(nowIso, tokenRow.account_id);

    const nextHash = hashPassword(newPassword);
    database
      .prepare(
        "UPDATE store_accounts SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ? AND role = 'ADMIN'"
      )
      .run(nextHash, nowIso, tokenRow.account_id);
  });

  tx();
}

// ---------------- Store-Specific Sales Persons Operations ----------------

export function getSalesPersonsByStore(storeId?: StoreId | null): SalesPerson[] {
  const database = getDb();
  const rows = storeId
    ? (database
        .prepare('SELECT * FROM sales_persons WHERE store_id = ? AND is_active = 1 ORDER BY LOWER(name) ASC')
        .all(storeId) as any[])
    : (database
        .prepare('SELECT * FROM sales_persons WHERE is_active = 1 ORDER BY store_id ASC, LOWER(name) ASC')
        .all() as any[]);

  return rows.map((r) => ({
    id: r.id,
    storeId: r.store_id as StoreId,
    name: r.name,
    isActive: r.is_active === 1,
    createdAt: r.created_at,
  }));
}

export function isValidSalesPersonForStore(storeId: StoreId, name: string): boolean {
  const cleanName = (name || '').trim();
  if (!cleanName) return false;
  const database = getDb();
  const row = database
    .prepare(
      'SELECT 1 FROM sales_persons WHERE store_id = ? AND is_active = 1 AND LOWER(TRIM(name)) = LOWER(TRIM(?))'
    )
    .get(storeId, cleanName);
  return !!row;
}

export function createSalesPerson(storeId: StoreId, name: string): SalesPerson {
  const canonical = resolveCanonicalStore(storeId);
  if (!canonical) {
    throw new Error('Invalid store.');
  }
  const cleanName = (name || '').trim();
  if (!cleanName) {
    throw new Error('Sales person name is required.');
  }
  const database = getDb();
  const existing = database
    .prepare('SELECT * FROM sales_persons WHERE store_id = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?))')
    .get(canonical.id, cleanName) as any;

  if (existing) {
    if (existing.is_active === 0) {
      database.prepare('UPDATE sales_persons SET is_active = 1, name = ? WHERE id = ?').run(cleanName, existing.id);
    }
    return {
      id: existing.id,
      storeId: existing.store_id as StoreId,
      name: cleanName,
      isActive: true,
      createdAt: existing.created_at,
    };
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  database
    .prepare('INSERT INTO sales_persons (id, store_id, name, is_active, created_at) VALUES (?, ?, ?, 1, ?)')
    .run(id, canonical.id, cleanName, now);

  return {
    id,
    storeId: canonical.id,
    name: cleanName,
    isActive: true,
    createdAt: now,
  };
}

export function deleteSalesPerson(id: string): boolean {
  const database = getDb();
  const res = database.prepare('UPDATE sales_persons SET is_active = 0 WHERE id = ?').run(id);
  return res.changes > 0;
}
