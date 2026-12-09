import path from 'path';
import fs from 'fs';
import { Pool, PoolClient } from 'pg';

export interface DbExecutor {
  readonly dialect: 'postgres' | 'sqlite';
  queryOne<T = any>(sql: string, params?: any[]): Promise<T | undefined>;
  queryAll<T = any>(sql: string, params?: any[]): Promise<T[]>;
  execute(sql: string, params?: any[]): Promise<{ changes: number }>;
  execRaw(sql: string): Promise<void>;
}

export function getPostgresConnectionString(): string {
  return (
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim() ||
    ''
  );
}

export function isPostgresMode(): boolean {
  const conn = getPostgresConnectionString();
  return conn.startsWith('postgres://') || conn.startsWith('postgresql://');
}

/**
 * Translates SQLite-style positional `?` placeholders to PostgreSQL `$1, $2, ...`,
 * ignoring `?` inside single-quoted string literals.
 */
export function toPostgresPlaceholders(sql: string): string {
  let out = '';
  let idx = 1;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += sql[i + 1];
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
    } else if (ch === '?' && !inSingleQuote) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

// ---------------- PostgreSQL Pool Singleton ----------------

let pgPool: Pool | null = null;

export function getPgPool(): Pool {
  if (!pgPool) {
    const connectionString = getPostgresConnectionString();
    if (!connectionString) {
      throw new Error('PostgreSQL connection string (DATABASE_URL / POSTGRES_URL) is not configured.');
    }
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');

    pgPool = new Pool({
      connectionString,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
    });
  }
  return pgPool;
}

function makePgExecutor(runner: Pool | PoolClient): DbExecutor {
  return {
    dialect: 'postgres',
    async queryOne<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
      const res = await runner.query(toPostgresPlaceholders(sql), params);
      return res.rows[0] as T | undefined;
    },
    async queryAll<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      const res = await runner.query(toPostgresPlaceholders(sql), params);
      return res.rows as T[];
    },
    async execute(sql: string, params: any[] = []): Promise<{ changes: number }> {
      const res = await runner.query(toPostgresPlaceholders(sql), params);
      return { changes: res.rowCount || 0 };
    },
    async execRaw(sql: string): Promise<void> {
      await runner.query(sql);
    },
  };
}

// ---------------- Local SQLite Singleton (Lazy-loaded, never opened on Vercel when Postgres is configured) ----------------

let sqliteDb: any = null;
let sqliteTxChain: Promise<unknown> = Promise.resolve();

function getSqliteDir(): string {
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

export function getRawSqliteDb(): any {
  if (!sqliteDb) {
    const BetterSqlite3 = require('better-sqlite3');
    const dbPath = path.join(getSqliteDir(), 'haritha.db');
    sqliteDb = new BetterSqlite3(dbPath);
    sqliteDb.pragma('journal_mode = WAL');
  }
  return sqliteDb;
}

function makeSqliteExecutor(database: any): DbExecutor {
  return {
    dialect: 'sqlite',
    async queryOne<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
      return database.prepare(sql).get(...params) as T | undefined;
    },
    async queryAll<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      return database.prepare(sql).all(...params) as T[];
    },
    async execute(sql: string, params: any[] = []): Promise<{ changes: number }> {
      const info = database.prepare(sql).run(...params);
      return { changes: info.changes || 0 };
    },
    async execRaw(sql: string): Promise<void> {
      database.exec(sql);
    },
  };
}

// ---------------- Unified Public Adapter API ----------------

let initPromise: Promise<void> | null = null;
let schemaInitializer: ((exec: DbExecutor) => Promise<void>) | null = null;

export function registerSchemaInitializer(fn: (exec: DbExecutor) => Promise<void>): void {
  schemaInitializer = fn;
  initPromise = null;
}

export async function ensureDbReady(): Promise<DbExecutor> {
  const exec = isPostgresMode()
    ? makePgExecutor(getPgPool())
    : makeSqliteExecutor(getRawSqliteDb());

  if (schemaInitializer) {
    if (!initPromise) {
      initPromise = schemaInitializer(exec).catch((err) => {
        initPromise = null;
        throw err;
      });
    }
    await initPromise;
  }

  return exec;
}

export async function getRawExecutorWithoutInit(): Promise<DbExecutor> {
  return isPostgresMode()
    ? makePgExecutor(getPgPool())
    : makeSqliteExecutor(getRawSqliteDb());
}

export async function withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
  await ensureDbReady();

  if (isPostgresMode()) {
    const client = await getPgPool().connect();
    try {
      await client.query('BEGIN');
      const result = await fn(makePgExecutor(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {}
      throw err;
    } finally {
      client.release();
    }
  }

  // Serialize async transactions on single-connection SQLite instance
  const runSerialized = async (): Promise<T> => {
    const raw = getRawSqliteDb();
    const txExec = makeSqliteExecutor(raw);
    raw.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn(txExec);
      raw.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        raw.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  };

  const next = sqliteTxChain.then(runSerialized, runSerialized);
  sqliteTxChain = next.catch(() => {});
  return next;
}
