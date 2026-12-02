import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
  bigserial,
} from 'drizzle-orm/pg-core';
import { createdAt, utcTimestamp } from './columns';

/**
 * SRS v1.3 §8.6 — settings(key TEXT PK, value JSONB).
 * Known keys and defaults live in `@tcoffee/be` domain/settings.ts.
 */
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  createdAt: createdAt(),
  updatedAt: utcTimestamp('updated_at').notNull().defaultNow(),
});

/**
 * SRS v1.3 §8.6 — internal users (OWNER/STAFF). Never deleted: `is_active` (INV-04).
 * `pin_hash` is NULL until the user sets their own PIN at first login (REQ-ACC-06).
 */
export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    phone: text('phone').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    pinHash: text('pin_hash'),
    fullName: text('full_name').notNull(),
    role: text('role', { enum: ['OWNER', 'STAFF'] }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    tokenVersion: integer('token_version').notNull().default(0),
    failedLoginCount: integer('failed_login_count').notNull().default(0),
    lockedUntil: utcTimestamp('locked_until'),
    mustChangePassword: boolean('must_change_password').notNull().default(true),
    lastLoginAt: utcTimestamp('last_login_at'),
    createdAt: createdAt(),
    updatedAt: utcTimestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [check('accounts_role_check', sql`${t.role} in ('OWNER', 'STAFF')`)],
);

/**
 * Devices allowed to log in with PIN (REQ-ACC-06, PO 02/12/2026). One row per (browser, account).
 * Only the SHA-256 of the device token is stored. A row stops working when the account's
 * `token_version` moves past the stored value (deactivate, log out everywhere, password reset).
 */
export const trustedDevices = pgTable(
  'trusted_devices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id),
    tokenHash: text('token_hash').notNull(),
    tokenVersion: integer('token_version').notNull(),
    label: text('label'),
    createdAt: createdAt(),
    lastUsedAt: utcTimestamp('last_used_at').notNull().defaultNow(),
    expiresAt: utcTimestamp('expires_at').notNull(),
    revokedAt: utcTimestamp('revoked_at'),
  },
  (t) => [uniqueIndex('trusted_devices_token_account_uq').on(t.tokenHash, t.accountId)],
);

/**
 * SRS v1.3 §8.6 + INV-06 — business audit log. INSERT only (REQ-LOG-03): no UPDATE/DELETE
 * endpoint, and a guard trigger in migration 0002 rejects UPDATE/DELETE at the DB level.
 * `actor_id` is polymorphic (account, guest device, bar device) → no FK.
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actorType: text('actor_type', {
      enum: ['ACCOUNT', 'GUEST_DEVICE', 'BAR_DEVICE', 'SYSTEM'],
    }).notNull(),
    actorId: uuid('actor_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    beforeJson: jsonb('before_json'),
    afterJson: jsonb('after_json'),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'audit_logs_actor_type_check',
      sql`${t.actorType} in ('ACCOUNT', 'GUEST_DEVICE', 'BAR_DEVICE', 'SYSTEM')`,
    ),
    index('audit_logs_created_at_idx').on(t.createdAt),
    index('audit_logs_actor_idx').on(t.actorType, t.actorId, t.createdAt),
    index('audit_logs_action_idx').on(t.action, t.createdAt),
    index('audit_logs_entity_idx').on(t.entityType, t.entityId),
  ],
);

/** SRS v1.3 §8.6 + INV-08 — one idempotency mechanism for every client write. */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    actorScope: text('actor_scope').notNull(),
    key: text('key').notNull(),
    endpoint: text('endpoint').notNull(),
    requestHash: text('request_hash').notNull(),
    status: text('status', { enum: ['PROCESSING', 'COMPLETED'] }).notNull(),
    responseStatus: integer('response_status'),
    response: jsonb('response'),
    createdAt: createdAt(),
    expiresAt: utcTimestamp('expires_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.actorScope, t.key] }),
    index('idempotency_keys_expires_idx').on(t.expiresAt),
  ],
);
