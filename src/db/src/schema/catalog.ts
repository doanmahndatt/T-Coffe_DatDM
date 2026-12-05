import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, money, utcTimestamp } from './columns';

/**
 * SRS v1.3 §8.1 — catalog. Nothing here is ever deleted: `archived_at` (INV-04).
 * `is_available` (out of stock) is a separate flag and never replaces archiving.
 * Names are unique among non-archived rows, so the menu import and the admin screens can
 * refer to them unambiguously; an archived name can be reused.
 */

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: utcTimestamp('archived_at'),
    createdAt: createdAt(),
    updatedAt: utcTimestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('categories_name_active_uq')
      .on(sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
  ],
);

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id),
    name: text('name').notNull(),
    /** R2 object key in the public bucket (REQ-NFR-41: the DB stores keys, not URLs). */
    imageKey: text('image_key'),
    description: text('description'),
    /** Prepared for Phase 2 (several preparation stations). Unused in v1.0. */
    station: text('station'),
    isAvailable: boolean('is_available').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: utcTimestamp('archived_at'),
    createdAt: createdAt(),
    updatedAt: utcTimestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('products_name_active_uq')
      .on(sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
    index('products_category_idx').on(t.categoryId),
  ],
);

/** REQ-PRD-03: every product has ≥ 1 variant (size) with its own price. */
export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    name: text('name').notNull(),
    price: money('price').notNull(),
    isAvailable: boolean('is_available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: utcTimestamp('archived_at'),
    createdAt: createdAt(),
    updatedAt: utcTimestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('product_variants_price_check', sql`${t.price} >= 0`),
    uniqueIndex('product_variants_name_active_uq')
      .on(t.productId, sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
    index('product_variants_product_idx').on(t.productId),
  ],
);

/** REQ-PRD-04: option groups exist on their own and are shared by many products. */
export const optionGroups = pgTable(
  'option_groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    isRequired: boolean('is_required').notNull().default(false),
    minSelect: integer('min_select').notNull().default(0),
    maxSelect: integer('max_select').notNull().default(1),
    archivedAt: utcTimestamp('archived_at'),
    createdAt: createdAt(),
    updatedAt: utcTimestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check(
      'option_groups_select_check',
      sql`${t.minSelect} >= 0 and ${t.maxSelect} >= 1 and ${t.minSelect} <= ${t.maxSelect}`,
    ),
    uniqueIndex('option_groups_name_active_uq')
      .on(sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
  ],
);

export const productOptionGroups = pgTable(
  'product_option_groups',
  {
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    optionGroupId: uuid('option_group_id')
      .notNull()
      .references(() => optionGroups.id),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.optionGroupId] }),
    index('product_option_groups_group_idx').on(t.optionGroupId),
  ],
);

/** REQ-PRD-05: price_delta is integer VND and may be 0. No negative deltas: v1.0 has no discounts. */
export const modifiers = pgTable(
  'modifiers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    optionGroupId: uuid('option_group_id')
      .notNull()
      .references(() => optionGroups.id),
    name: text('name').notNull(),
    priceDelta: money('price_delta').notNull().default(0),
    isAvailable: boolean('is_available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: utcTimestamp('archived_at'),
    createdAt: createdAt(),
    updatedAt: utcTimestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('modifiers_price_delta_check', sql`${t.priceDelta} >= 0`),
    uniqueIndex('modifiers_name_active_uq')
      .on(t.optionGroupId, sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
    index('modifiers_group_idx').on(t.optionGroupId),
  ],
);
