import { defineConfig } from 'drizzle-kit';

// Migrations are forward-only and must stay backward-compatible (REQ-NFR-34).
// Rollback strategy = restore from the 15-minute R2 backup (REQ-NFR-19/20).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://tcoffee:tcoffee@localhost:5433/tcoffee',
  },
  strict: true,
  verbose: true,
});
