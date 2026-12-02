import { jsonb, pgTable, text } from 'drizzle-orm/pg-core';
import { createdAt, utcTimestamp } from './columns';

/**
 * SRS v1.3 §8.6 — settings(key TEXT PK, value JSONB).
 * Known keys: cash_variance_threshold, sound_config, pending_session_timeout_min,
 * qr_display_ttl_min, guest_void_window_sec.
 */
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  createdAt: createdAt(),
  updatedAt: utcTimestamp('updated_at').notNull().defaultNow(),
});
