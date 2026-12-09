import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { getAllStoreAccounts, getDb, getSalesPersonsByStore, runSafeMigrations } from '../src/lib/db';
import { HARITHA_STORES } from '../src/lib/types';

function assert(cond: any, msg: string) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function runMigrationTest() {
console.log('=== DATABASE MIGRATION, INTEGRITY & STORE CREDENTIAL CHECK ===\n');

// 1. Run safe migrations on existing production/local DB (data/haritha.db)
const db = getDb();
await runSafeMigrations(db);

const counts = db
  .prepare('SELECT store, store_id, needs_store_review, COUNT(*) as cnt FROM quotations GROUP BY store, store_id, needs_store_review')
  .all() as Array<{ store: string; store_id: string | null; needs_store_review: number; cnt: number }>;

console.log('Existing quotations distribution after migration:', counts);
assert(counts.some((c) => c.store_id === 'whitefield' && c.cnt >= 100), 'Whitefield historical quotations preserved');
assert(counts.some((c) => c.store_id === 'battarahalli' && c.cnt >= 10), 'Battarahalli historical quotations preserved');
assert(counts.some((c) => c.store_id === 'basavanagudi' && c.cnt >= 9), 'Basavanagudi historical quotations preserved');

// 2. Verify all 5 stores + admin + super_admin exist with scrypt hashed passwords (never plain text)
const accounts = await getAllStoreAccounts();
assert(accounts.length >= 7, `Expected >= 7 accounts (super_admin + admin + 5 stores), got ${accounts.length}`);
assert(accounts.some((a) => a.role === 'SUPER_ADMIN'), 'SUPER_ADMIN account must be seeded');
assert(accounts.some((a) => a.role === 'ADMIN'), 'ADMIN account must be seeded');
for (const s of HARITHA_STORES) {
  assert(accounts.some((a) => a.role === 'STORE' && a.storeId === s.id), `Missing STORE account for ${s.id}`);
}
const rawAccountRows = db.prepare('SELECT id, password_hash FROM store_accounts').all() as Array<{ id: string; password_hash: string }>;
for (const row of rawAccountRows) {
  assert(row.password_hash.startsWith('scrypt:') && row.password_hash.split(':').length === 3, `Weak/unhashed password for ${row.id}`);
}
console.log('✓ All 7+ accounts (super_admin + admin + 5 stores) seeded with salted scrypt password hashes.');

// 3. Verify store-specific sales persons across all 5 stores
for (const s of HARITHA_STORES) {
  const sps = await getSalesPersonsByStore(s.id);
  assert(sps.length > 0, `Expected sales persons for ${s.name}`);
  assert(sps.every((sp) => sp.storeId === s.id), `Misassigned sales person in ${s.name}`);
  console.log(`✓ ${s.name} sales persons: [${sps.map((x) => x.name).join(', ')}]`);
}

// 4. Verify unidentifiable legacy store gets flagged (needs_store_review = 1), NEVER guessed
const tmpDbPath = path.join(os.tmpdir(), `haritha_mig_test_${Date.now()}.db`);
const tmpDb = new Database(tmpDbPath);
tmpDb.exec(`
  CREATE TABLE quotations (
    id TEXT PRIMARY KEY,
    quotation_number TEXT NOT NULL UNIQUE,
    quotation_date TEXT NOT NULL,
    store TEXT DEFAULT '',
    store_id TEXT,
    needs_store_review INTEGER NOT NULL DEFAULT 0,
    sales_person_name TEXT DEFAULT '',
    customer_name TEXT NOT NULL,
    total_qty INTEGER DEFAULT 0,
    total_mrp REAL DEFAULT 0,
    total_discount REAL DEFAULT 0,
    grand_total REAL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE store_accounts (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL,
    store_id TEXT,
    store_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE sales_persons (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    name TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    UNIQUE(store_id, name)
  );
`);
const now = new Date().toISOString();
tmpDb.prepare("INSERT INTO quotations (id, quotation_number, quotation_date, store, customer_name, created_at, updated_at) VALUES ('q-wf', 'HE-1', '01/01/2026', 'Whitefield', 'C1', ?, ?)").run(now, now);
tmpDb.prepare("INSERT INTO quotations (id, quotation_number, quotation_date, store, customer_name, created_at, updated_at) VALUES ('q-hk', 'HE-2', '01/01/2026', 'Hoskote', 'C2', ?, ?)").run(now, now);
tmpDb.prepare("INSERT INTO quotations (id, quotation_number, quotation_date, store, customer_name, created_at, updated_at) VALUES ('q-unk', 'HE-3', '01/01/2026', 'Old Unmapped Branch', 'C3', ?, ?)").run(now, now);
tmpDb.prepare("INSERT INTO quotations (id, quotation_number, quotation_date, store, customer_name, created_at, updated_at) VALUES ('q-empty', 'HE-4', '01/01/2026', '', 'C4', ?, ?)").run(now, now);

await runSafeMigrations(tmpDb);

const rWf = tmpDb.prepare("SELECT store_id, needs_store_review FROM quotations WHERE id = 'q-wf'").get() as any;
const rHk = tmpDb.prepare("SELECT store_id, needs_store_review FROM quotations WHERE id = 'q-hk'").get() as any;
const rUnk = tmpDb.prepare("SELECT store_id, needs_store_review FROM quotations WHERE id = 'q-unk'").get() as any;
const rEmpty = tmpDb.prepare("SELECT store_id, needs_store_review FROM quotations WHERE id = 'q-empty'").get() as any;
tmpDb.close();
fs.unlinkSync(tmpDbPath);

assert(rWf.store_id === 'whitefield' && rWf.needs_store_review === 0, 'q-wf should map to whitefield');
assert(rHk.store_id === 'hoskote' && rHk.needs_store_review === 0, 'q-hk should map to hoskote');
assert(rUnk.store_id === null && rUnk.needs_store_review === 1, 'Unknown store must be flagged, not guessed');
assert(rEmpty.store_id === null && rEmpty.needs_store_review === 1, 'Empty store must be flagged, not guessed');
console.log('✓ Unidentifiable legacy store records safely flagged for administrator review instead of guessing.');
console.log('\n=== ALL DATABASE MIGRATION & ACCOUNT INTEGRITY CHECKS PASSED! ===');
}

runMigrationTest().catch((err) => {
  console.error(err);
  process.exit(1);
});
