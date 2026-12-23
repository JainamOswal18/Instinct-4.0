/** One small database interface over Supabase Postgres (deployed) and embedded Postgres (local, tests, offline demo). */
import { mkdirSync } from 'node:fs';
import { SCHEMA_SQL } from './schema.ts';

export type Row = Record<string, any>;
export interface Sql {
  /** Rows for one statement. Send JSON columns as `JSON.stringify` text. */
  q<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Sql {
  tx<T>(work: (sql: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** `prepare: false` skips creating tables, for servers that start often. */
export async function openDb(url?: string, dataDir?: string, { prepare = true } = {}): Promise<Db> {
  const db = url ? await openPostgres(url) : await openEmbedded(dataDir);
  if (!prepare) return db;
  await db.tx(async (sql) => {
    for (const statement of SCHEMA_SQL.split(/;\s*\n/).filter((s) => s.trim())) await sql.q(statement);
  });
  return db;
}

async function openPostgres(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const pool = new pg.Pool({
    connectionString: url.split('?')[0],
    // Supabase signs with its own authority, so the link is encrypted but the certificate is not checked.
    ssl: local ? false : { rejectUnauthorized: false },
    max: 5,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', (e) => console.error('database pool:', e.message));
  return {
    q: async (text, params) => (await pool.query(text, params as any[])).rows as any,
    async tx(work) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await work({ q: async (text, params) => (await client.query(text, params as any[])).rows as any });
        await client.query('commit');
        return result;
      } catch (e) {
        await client.query('rollback').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function openEmbedded(dataDir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const lite = await PGlite.create(dataDir);
  return {
    q: async (text, params) => (await lite.query(text, params as any[])).rows as any,
    tx: (work) => lite.transaction((t) => work({ q: async (text, params) => (await t.query(text, params as any[])).rows as any })) as any,
    close: () => lite.close(),
  };
}
