import { bigint, timestamp } from 'drizzle-orm/pg-core';

/**
 * INV-01: every money column is BIGINT VND, read as a JS integer `number`.
 * VND amounts stay far below Number.MAX_SAFE_INTEGER (9e15), so `mode: 'number'` is safe.
 */
export const money = (name: string) => bigint(name, { mode: 'number' });

/** Every timestamp is stored in UTC (`timestamptz`). Business date is computed in `@tcoffee/be`. */
export const utcTimestamp = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const createdAt = () => utcTimestamp('created_at').notNull().defaultNow();
