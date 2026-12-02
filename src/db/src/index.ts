import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index';

export type Db = PostgresJsDatabase<typeof schema>;

let cached: { db: Db; sql: postgres.Sql } | undefined;

/** Single connection pool per Node process (one VPS, one app instance — SRS §10.2). */
export function getDb(): { db: Db; sql: postgres.Sql } {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const sql = postgres(url, { max: 10, connection: { TimeZone: 'UTC' } });
  cached = { db: drizzle(sql, { schema }), sql };
  return cached;
}

export { schema };
