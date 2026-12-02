// Applies pending migrations. Plain JS so it runs inside the Docker `migrate` service without a TS toolchain.
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { fileURLToPath } from 'node:url';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error(JSON.stringify({ level: 'error', msg: 'DATABASE_URL is not set' }));
  process.exit(1);
}

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));
const sql = postgres(url, { max: 1, onnotice: () => {} });

try {
  await migrate(drizzle(sql), { migrationsFolder });
  console.log(JSON.stringify({ level: 'info', msg: 'migrations applied', migrationsFolder }));
} catch (err) {
  console.error(JSON.stringify({ level: 'error', msg: 'migration failed', error: String(err) }));
  process.exitCode = 1;
} finally {
  await sql.end();
}
