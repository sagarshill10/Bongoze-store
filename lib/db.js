import { createClient } from '@libsql/client';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

let client = null;
let schemaReady = false;

export function getDb() {
  if (client) return client;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  // libsql does not create parent directories for local file DBs — do it here
  // so `file:./data/store.db` works on a fresh checkout.
  if (url.startsWith('file:')) {
    mkdirSync(dirname(resolve(url.slice('file:'.length))), { recursive: true });
  }
  const options = { url };
  if (url.startsWith('libsql://') && process.env.TURSO_AUTH_TOKEN) {
    options.authToken = process.env.TURSO_AUTH_TOKEN;
  }
  client = createClient(options);
  return client;
}

export async function all(sql, params = []) {
  const result = await getDb().execute({ sql, args: params });
  return result.rows;
}

export async function get(sql, params = []) {
  const rows = await all(sql, params);
  return rows[0] ?? null;
}

export async function run(sql, params = []) {
  return getDb().execute({ sql, args: params });
}

export async function ensureSchema() {
  if (schemaReady) return;
  const db = getDb();
  const sql = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
  const statements = sql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  for (const statement of statements) {
    await db.execute(statement);
  }
  // Columns added after the first deploy: CREATE TABLE IF NOT EXISTS does
  // not add them to a live database, so add them here when missing.
  // Runs on every first request / migrate, so it also upgrades Turso.
  const extraColumns = [
    ['settings', 'logo_url', "TEXT NOT NULL DEFAULT ''"],
    ['settings', 'favicon_url', "TEXT NOT NULL DEFAULT ''"],
    ['settings', 'faq', "TEXT NOT NULL DEFAULT '[]'"],
    ['products', 'delivery_url', "TEXT NOT NULL DEFAULT ''"],
    ['products', 'delivery_note', "TEXT NOT NULL DEFAULT ''"],
    ['orders', 'coupon_code', "TEXT NOT NULL DEFAULT ''"],
    ['orders', 'discount', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [table, column, def] of extraColumns) {
    try {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
    } catch (e) {
      // "duplicate column name" = already there; anything else is real.
      if (!String(e?.message || e).includes('duplicate column')) throw e;
    }
  }
  schemaReady = true;
}
