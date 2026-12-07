import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import {
  DealershipSettings,
  OfficialProduct,
  QUOTATION_STATUS_OPTIONS,
  Quotation,
  QuotationItem,
  QuotationStatus,
} from '../types';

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
    "Prices are generated automatically. Please verify with the store."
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
  try { database.exec("ALTER TABLE quotations ADD COLUMN store TEXT DEFAULT 'Whitefield';"); } catch(e) {}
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
  const selectedStore = quotation.store || quotation.customer.store || 'Whitefield';
  const salesPersonName = (quotation.salesPersonName ?? quotation.customer.salesPersonName ?? '').trim();
  const quotationCreatedBy = (quotation.quotationCreatedBy ?? quotation.customer.quotationCreatedBy ?? '').trim();
  const referenceArchitectName = (quotation.referenceArchitectName ?? quotation.customer.referenceArchitectName ?? '').trim();
  const nextFollowUpDate = (quotation.nextFollowUpDate ?? quotation.customer.nextFollowUpDate ?? '').trim();

  const normalizedStatus = normalizeQuotationStatus(quotation.status);

  const savedItems: QuotationItem[] = [];
  const createTx = database.transaction(() => {
    database.prepare(`
      INSERT INTO quotations (
        id, quotation_number, quotation_date, store,
        sales_person_name, quotation_created_by, reference_architect_name, next_follow_up_date,
        customer_name, customer_phone, customer_email, customer_address,
        total_qty, total_mrp, total_discount, grand_total, notes, bank_details, company_info, created_at, updated_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      quotation.id,
      quotation.quotationNumber,
      quotation.date,
      selectedStore,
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
    store: selectedStore,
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

  const store = row.store || 'Whitefield';
  const salesPersonName = row.sales_person_name || '';
  const quotationCreatedBy = row.quotation_created_by || '';
  const referenceArchitectName = row.reference_architect_name || '';
  const nextFollowUpDate = row.next_follow_up_date || '';

  return {
    id: row.id,
    quotationNumber: row.quotation_number,
    date: row.quotation_date,
    store,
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

export function getAllQuotations(query?: string, salesPerson?: string): Quotation[] {
  const database = getDb();
  const conditions: string[] = [];
  const params: any[] = [];
  let joinItems = false;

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
    store: original.store || 'Whitefield',
    salesPersonName: original.salesPersonName || '',
    quotationCreatedBy: original.quotationCreatedBy || '',
    referenceArchitectName: original.referenceArchitectName || '',
    nextFollowUpDate: original.nextFollowUpDate || '',
    customer: {
      ...original.customer,
      date: dateStr,
      store: original.store || 'Whitefield',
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

export function deleteQuotation(id: string): boolean {
  const database = getDb();
  const deleteTx = database.transaction(() => {
    database.prepare('DELETE FROM quotation_items WHERE quotation_id = ?').run(id);
    database.prepare('DELETE FROM quotations WHERE id = ?').run(id);
  });
  deleteTx();
  return true;
}
