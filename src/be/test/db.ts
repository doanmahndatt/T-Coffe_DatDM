import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { schema, type Db } from '@tcoffee/db';

/**
 * Integration tests run against `<DATABASE_URL db>_test`, created and migrated on demand,
 * so they never touch dev data.
 */
const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../db/migrations',
);

let cached: Promise<{ db: Db; sql: postgres.Sql }> | undefined;

async function setup() {
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is required for integration tests (pnpm db:up)');
  const url = new URL(base);
  const testDb = `${url.pathname.slice(1)}_test`;
  const admin = postgres(base, { max: 1, onnotice: () => {} });
  const exists = await admin`select 1 from pg_database where datname = ${testDb}`;
  if (exists.length === 0) await admin.unsafe(`create database "${testDb}"`);
  await admin.end();

  url.pathname = `/${testDb}`;
  const sql = postgres(url.toString(), {
    max: 5,
    connection: { TimeZone: 'UTC' },
    onnotice: () => {},
  });
  const db = drizzle(sql, { schema });
  await migrate(db, { migrationsFolder });
  return { db, sql };
}

export function testDb() {
  cached ??= setup();
  return cached;
}

/**
 * Empty every table. audit_logs refuses TRUNCATE by design (REQ-LOG-03); tests bypass the guard
 * with session_replication_role, which needs a superuser — only the local/CI test database has one.
 */
export async function resetDb(): Promise<void> {
  const { sql } = await testDb();
  await sql.begin(async (tx) => {
    await tx.unsafe('set local session_replication_role = replica');
    await tx.unsafe(
      'truncate audit_logs, trusted_devices, idempotency_keys, settings, product_option_groups, modifiers, option_groups, product_variants, products, categories, accounts',
    );
  });
}
