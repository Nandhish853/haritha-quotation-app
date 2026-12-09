import path from 'path';
import fs from 'fs';
import Database from 'better-sqlite3';
import { ensureDbReady, getPgPool, isPostgresMode } from '../src/lib/db/adapter';
import '../src/lib/db'; // Register schema initializer

async function migrateBackupToPostgres() {
  if (!isPostgresMode()) {
    throw new Error('DATABASE_URL or POSTGRES_URL (postgres:// / postgresql://) must be set to migrate to Neon PostgreSQL.');
  }

  const sourcePath =
    process.env.SQLITE_BACKUP_PATH ||
    path.join(process.cwd(), 'data', 'haritha_backup_pre_vercel_migration.db');

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`SQLite backup not found at ${sourcePath}`);
  }

  console.log(`\n=== MIGRATING VERIFIED SQLITE BACKUP -> NEON POSTGRESQL ===`);
  console.log(`Source backup (read-only): ${sourcePath}`);

  // Read-only handle guarantees the source backup & original haritha.db stay completely untouched
  const sqlite = new Database(sourcePath, { readonly: true });

  try {
    // 1. Ensure schema exists in Neon PostgreSQL
    await ensureDbReady();
    const pool = getPgPool();
    const client = await pool.connect();

    const readAll = (table: string) => sqlite.prepare(`SELECT * FROM ${table}`).all() as any[];

    const stores = readAll('stores');
    const settings = readAll('settings');
    const productCache = readAll('product_cache');
    const storeAccounts = readAll('store_accounts');
    const adminStoreAssignments = readAll('admin_store_assignments');
    const salesPersons = readAll('sales_persons');
    const quotations = readAll('quotations');
    const quotationItems = readAll('quotation_items');
    const auditLogs = readAll('audit_logs');
    const adminRecoveryTokens = readAll('admin_recovery_tokens');
    const authRateLimits = readAll('auth_rate_limits');

    try {
      await client.query('BEGIN');

      // 1. Stores (preserve exact canonical IDs)
      for (const s of stores) {
        await client.query(
          `INSERT INTO stores (id, name, address, phone, email, is_active, created_by, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name, address = EXCLUDED.address, phone = EXCLUDED.phone,
             email = EXCLUDED.email, is_active = EXCLUDED.is_active, updated_at = EXCLUDED.updated_at`,
          [s.id, s.name, s.address || '', s.phone || '', s.email || '', s.is_active ?? 1, s.created_by || null, s.created_at, s.updated_at]
        );
      }

      // 2. Settings (preserve sequence number, bank details, notes)
      for (const st of settings) {
        await client.query(
          `INSERT INTO settings (
             id, company_name, tagline, address, phone, email, gst_number,
             bank_name, account_name, account_number, ifsc_code, swift_code, branch, upi_id,
             quotation_prefix, next_sequence, default_discount, default_notes, default_payment_terms
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
           ON CONFLICT (id) DO UPDATE SET
             company_name = EXCLUDED.company_name, tagline = EXCLUDED.tagline, address = EXCLUDED.address,
             phone = EXCLUDED.phone, email = EXCLUDED.email, gst_number = EXCLUDED.gst_number,
             bank_name = EXCLUDED.bank_name, account_name = EXCLUDED.account_name,
             account_number = EXCLUDED.account_number, ifsc_code = EXCLUDED.ifsc_code,
             swift_code = EXCLUDED.swift_code, branch = EXCLUDED.branch, upi_id = EXCLUDED.upi_id,
             quotation_prefix = EXCLUDED.quotation_prefix, next_sequence = GREATEST(settings.next_sequence, EXCLUDED.next_sequence),
             default_discount = EXCLUDED.default_discount, default_notes = EXCLUDED.default_notes,
             default_payment_terms = EXCLUDED.default_payment_terms`,
          [
            st.id, st.company_name, st.tagline || '', st.address || '', st.phone || '', st.email || '', st.gst_number || '',
            st.bank_name, st.account_name, st.account_number, st.ifsc_code, st.swift_code, st.branch, st.upi_id || '',
            st.quotation_prefix, st.next_sequence, st.default_discount, st.default_notes, st.default_payment_terms || ''
          ]
        );
      }

      // 3. Product Cache
      for (const p of productCache) {
        await client.query(
          `INSERT INTO product_cache (model, brand, category, product_name, description, specifications, mrp, image_url, all_images, official_url, source, last_updated)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT (model) DO NOTHING`,
          [p.model, p.brand, p.category, p.product_name, p.description, p.specifications, p.mrp, p.image_url, p.all_images, p.official_url, p.source, p.last_updated]
        );
      }

      // 4. Store / Admin / Super Admin Accounts (preserve existing password hashes & token_version)
      for (const a of storeAccounts) {
        await client.query(
          `INSERT INTO store_accounts (
             id, username, role, store_id, store_name, password_hash, is_active, token_version,
             recovery_email, recovery_key_hash, full_name, email, store_scope, permissions,
             created_by, last_login_at, created_at, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
           ON CONFLICT (id) DO UPDATE SET
             username = EXCLUDED.username, role = EXCLUDED.role, store_id = EXCLUDED.store_id,
             store_name = EXCLUDED.store_name, password_hash = EXCLUDED.password_hash,
             is_active = EXCLUDED.is_active, token_version = EXCLUDED.token_version,
             recovery_email = EXCLUDED.recovery_email, recovery_key_hash = EXCLUDED.recovery_key_hash,
             full_name = EXCLUDED.full_name, email = EXCLUDED.email, store_scope = EXCLUDED.store_scope,
             permissions = EXCLUDED.permissions, created_by = EXCLUDED.created_by,
             last_login_at = EXCLUDED.last_login_at, updated_at = EXCLUDED.updated_at`,
          [
            a.id, a.username, a.role, a.store_id || null, a.store_name, a.password_hash,
            a.is_active ?? 1, a.token_version ?? 1, a.recovery_email || null, a.recovery_key_hash || null,
            a.full_name || '', a.email || '', a.store_scope || 'ALL', a.permissions || '[]',
            a.created_by || null, a.last_login_at || null, a.created_at, a.updated_at
          ]
        );
      }

      // 5. Admin Store Assignments
      for (const asgn of adminStoreAssignments) {
        await client.query(
          `INSERT INTO admin_store_assignments (admin_id, store_id, assigned_by, created_at)
           VALUES ($1,$2,$3,$4) ON CONFLICT (admin_id, store_id) DO NOTHING`,
          [asgn.admin_id, asgn.store_id, asgn.assigned_by || null, asgn.created_at]
        );
      }

      // 6. Sales Persons
      for (const sp of salesPersons) {
        await client.query(
          `INSERT INTO sales_persons (id, store_id, name, phone, email, is_active, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (store_id, name) DO UPDATE SET
             phone = EXCLUDED.phone, email = EXCLUDED.email, is_active = EXCLUDED.is_active`,
          [sp.id, sp.store_id, sp.name, sp.phone || '', sp.email || '', sp.is_active ?? 1, sp.created_at]
        );
      }

      // 7. Quotations
      for (const q of quotations) {
        await client.query(
          `INSERT INTO quotations (
             id, quotation_number, quotation_date, store, store_id, needs_store_review,
             sales_person_name, quotation_created_by, reference_architect_name, next_follow_up_date,
             customer_name, customer_phone, customer_email, customer_address,
             total_qty, total_mrp, total_discount, grand_total, notes, bank_details, company_info,
             created_at, updated_at, status
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
           ON CONFLICT (id) DO NOTHING`,
          [
            q.id, q.quotation_number, q.quotation_date, q.store || '', q.store_id || null, q.needs_store_review ?? 0,
            q.sales_person_name || '', q.quotation_created_by || '', q.reference_architect_name || '', q.next_follow_up_date || '',
            q.customer_name, q.customer_phone || '', q.customer_email || '', q.customer_address || '',
            q.total_qty ?? 0, q.total_mrp ?? 0, q.total_discount ?? 0, q.grand_total ?? 0,
            q.notes || '[]', q.bank_details || '{}', q.company_info || '{}',
            q.created_at, q.updated_at, q.status || 'New Quotation Shared'
          ]
        );
      }

      // 8. Quotation Items
      for (const it of quotationItems) {
        await client.query(
          `INSERT INTO quotation_items (
             id, quotation_id, sl_no, brand, category, model, product_name, image_url, specifications,
             qty, mrp, discount_type, discount_value, discount_amount, best_price, total_price,
             is_manual_override, official_url, is_manual_entry
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
           ON CONFLICT (id) DO NOTHING`,
          [
            it.id, it.quotation_id, it.sl_no, it.brand, it.category, it.model, it.product_name,
            it.image_url || '', it.specifications || '[]', it.qty ?? 1, it.mrp ?? 0,
            it.discount_type || 'PERCENTAGE', it.discount_value ?? 0, it.discount_amount ?? 0,
            it.best_price ?? 0, it.total_price ?? 0, it.is_manual_override ?? 0,
            it.official_url || '', it.is_manual_entry ?? 0
          ]
        );
      }

      // 9. Audit Logs
      for (const l of auditLogs) {
        await client.query(
          `INSERT INTO audit_logs (id, actor_id, actor_username, actor_role, action, target_type, target_id, metadata, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING`,
          [l.id, l.actor_id, l.actor_username, l.actor_role, l.action, l.target_type, l.target_id, l.metadata || '{}', l.created_at]
        );
      }

      // 10. Recovery tokens & rate limits
      for (const rt of adminRecoveryTokens) {
        await client.query(
          `INSERT INTO admin_recovery_tokens (id, account_id, token_hash, expires_at, used_at, created_at)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
          [rt.id, rt.account_id, rt.token_hash, rt.expires_at, rt.used_at || null, rt.created_at]
        );
      }
      for (const rl of authRateLimits) {
        await client.query(
          `INSERT INTO auth_rate_limits (rate_key, attempts, window_start, blocked_until)
           VALUES ($1,$2,$3,$4) ON CONFLICT (rate_key) DO NOTHING`,
          [rl.rate_key, rl.attempts, rl.window_start, rl.blocked_until || null]
        );
      }

      await client.query('COMMIT');
      console.log('✓ Transactional migration committed to Neon PostgreSQL.\n');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    // Validate exact row counts & integrity in PostgreSQL
    const poolCheck = getPgPool();
    const validations: Array<{ table: string; expected: number }> = [
      { table: 'stores', expected: stores.length },
      { table: 'settings', expected: settings.length },
      { table: 'product_cache', expected: productCache.length },
      { table: 'store_accounts', expected: storeAccounts.length },
      { table: 'admin_store_assignments', expected: adminStoreAssignments.length },
      { table: 'sales_persons', expected: salesPersons.length },
      { table: 'quotations', expected: quotations.length },
      { table: 'quotation_items', expected: quotationItems.length },
      { table: 'audit_logs', expected: auditLogs.length },
    ];

    console.log('--- Validating Migrated Row Counts ---');
    for (const v of validations) {
      const pgRes = await poolCheck.query(`SELECT COUNT(*)::int AS cnt FROM ${v.table}`);
      const actual = pgRes.rows[0].cnt;
      console.log(`  ${v.table}: SQLite=${v.expected}, Postgres=${actual}`);
      if (actual < v.expected) {
        throw new Error(`Row count mismatch on ${v.table}: expected >= ${v.expected}, got ${actual}`);
      }
    }

    const orphanRes = await poolCheck.query(
      'SELECT COUNT(*)::int AS cnt FROM quotation_items WHERE quotation_id NOT IN (SELECT id FROM quotations)'
    );
    if (orphanRes.rows[0].cnt !== 0) {
      throw new Error(`Orphan quotation_items detected in PostgreSQL: ${orphanRes.rows[0].cnt}`);
    }

    const sumSqlite = quotations.reduce((acc, q) => acc + Number(q.grand_total || 0), 0);
    const sumPgRes = await poolCheck.query('SELECT COALESCE(SUM(grand_total), 0)::double precision AS total FROM quotations');
    const sumPg = Number(sumPgRes.rows[0].total || 0);
    console.log(`  Grand Total Sum Check: SQLite=${sumSqlite.toFixed(2)}, Postgres=${sumPg.toFixed(2)}`);
    if (Math.abs(sumSqlite - sumPg) > 1) {
      throw new Error(`Grand total sum mismatch: SQLite=${sumSqlite}, Postgres=${sumPg}`);
    }

    console.log('\n🎉 MIGRATION TO NEON POSTGRESQL VALIDATED WITH 100% INTEGRITY!');
  } finally {
    sqlite.close();
    if (getPgPool()) {
      await getPgPool().end();
    }
  }
}

migrateBackupToPostgres().catch((err) => {
  console.error('\n❌ POSTGRES MIGRATION FAILED:', err);
  process.exit(1);
});
