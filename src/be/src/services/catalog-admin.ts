import { and, asc, count, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { schema } from '@tcoffee/db';
import {
  DEFAULT_VARIANT_NAME,
  MAX_DESCRIPTION_LENGTH,
  cleanName,
  isValidPrice,
  validateOptionGroupConfig,
} from '../domain/catalog';
import { writeAudit, type Actor } from './audit';
import type { Ctx, Tx } from './context';
import { AppError } from './errors';

/**
 * Catalog mutations (REQ-PRD-01…08). Every one writes an audit row in the same transaction
 * (INV-06); price changes get their own action so they are easy to find (REQ-PRD-07).
 * Nothing is deleted: archive/unarchive (INV-04). Old orders keep their snapshots (INV-02),
 * so editing or archiving never changes history.
 */

type CategoryRow = typeof schema.categories.$inferSelect;
type ProductRow = typeof schema.products.$inferSelect;
type VariantRow = typeof schema.productVariants.$inferSelect;
type GroupRow = typeof schema.optionGroups.$inferSelect;
type ModifierRow = typeof schema.modifiers.$inferSelect;

// ── helpers ──────────────────────────────────────────────────────────────────

function name(input: string, field = 'name'): string {
  const n = cleanName(input);
  if (!n) throw new AppError('VALIDATION', 'Tên không được trống và tối đa 80 ký tự.', { field });
  return n;
}

function price(value: unknown, field: string): number {
  if (!isValidPrice(value)) {
    throw new AppError('VALIDATION', 'Giá phải là số nguyên đồng, từ 0 đến 10.000.000.', { field });
  }
  return value;
}

function description(input: string | null | undefined): string | null {
  if (input === undefined || input === null) return null;
  const d = input.trim();
  if ([...d].length > MAX_DESCRIPTION_LENGTH) {
    throw new AppError('VALIDATION', `Mô tả tối đa ${MAX_DESCRIPTION_LENGTH} ký tự.`, {
      field: 'description',
    });
  }
  return d || null;
}

/** Friendly duplicate check among non-archived rows; the partial unique index is the real guard. */
async function assertNameFree(
  tx: Tx,
  table: PgTable & { name: PgColumn; archivedAt: PgColumn; id: PgColumn },
  value: string,
  what: string,
  scope?: SQL,
  exceptId?: string,
) {
  const [hit] = await tx
    .select({ id: table.id })
    .from(table)
    .where(
      and(
        sql`lower(${table.name}) = lower(${value})`,
        isNull(table.archivedAt),
        scope,
        exceptId ? ne(table.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  if (hit) throw new AppError('CONFLICT', `${what} "${value}" đã có.`, { field: 'name' });
}

async function lockRow<T>(
  tx: Tx,
  table: PgTable & { id: PgColumn },
  id: string,
  what: string,
): Promise<T> {
  const [row] = await tx.select().from(table).where(eq(table.id, id)).for('update');
  if (!row) throw new AppError('NOT_FOUND', `Không tìm thấy ${what}.`);
  return row as T;
}

async function nextSort(tx: Tx, column: PgColumn, where?: SQL): Promise<number> {
  const [r] = await tx
    .select({ max: sql<number | null>`max(${column})` })
    .from(column.table)
    .where(where);
  return (r?.max ?? -1) + 1;
}

const audit = (
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string,
  before?: unknown,
  after?: unknown,
) => writeAudit(tx, actor, { action, entityType, entityId, before, after }, ctx.now);

const snapCategory = (c: CategoryRow) => ({
  name: c.name,
  sortOrder: c.sortOrder,
  archivedAt: c.archivedAt,
});
const snapProduct = (p: ProductRow) => ({
  name: p.name,
  categoryId: p.categoryId,
  description: p.description,
  imageKey: p.imageKey,
  isAvailable: p.isAvailable,
  isFeatured: p.isFeatured,
  archivedAt: p.archivedAt,
});
const snapVariant = (v: VariantRow) => ({
  productId: v.productId,
  name: v.name,
  price: v.price,
  isAvailable: v.isAvailable,
  archivedAt: v.archivedAt,
});
const snapGroup = (g: GroupRow) => ({
  name: g.name,
  isRequired: g.isRequired,
  minSelect: g.minSelect,
  maxSelect: g.maxSelect,
  archivedAt: g.archivedAt,
});
const snapModifier = (m: ModifierRow) => ({
  optionGroupId: m.optionGroupId,
  name: m.name,
  priceDelta: m.priceDelta,
  isAvailable: m.isAvailable,
  archivedAt: m.archivedAt,
});

// ── categories (O-02) ────────────────────────────────────────────────────────

export async function createCategory(tx: Tx, ctx: Ctx, actor: Actor, input: { name: string }) {
  const n = name(input.name);
  await assertNameFree(tx, schema.categories, n, 'Danh mục');
  const [row] = await tx
    .insert(schema.categories)
    .values({
      name: n,
      sortOrder: await nextSort(tx, schema.categories.sortOrder),
      createdAt: ctx.now,
      updatedAt: ctx.now,
    })
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    'CATEGORY_CREATE',
    'category',
    row!.id,
    undefined,
    snapCategory(row!),
  );
  return row!;
}

export async function renameCategory(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  input: { name: string },
) {
  const before = await lockRow<CategoryRow>(tx, schema.categories, id, 'danh mục');
  const n = name(input.name);
  if (!before.archivedAt) await assertNameFree(tx, schema.categories, n, 'Danh mục', undefined, id);
  const [after] = await tx
    .update(schema.categories)
    .set({ name: n, updatedAt: ctx.now })
    .where(eq(schema.categories.id, id))
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    'CATEGORY_UPDATE',
    'category',
    id,
    snapCategory(before),
    snapCategory(after!),
  );
  return after!;
}

/** UIUX O-02: a category that still has products on the menu cannot be archived. */
export async function setCategoryArchived(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  archived: boolean,
) {
  const before = await lockRow<CategoryRow>(tx, schema.categories, id, 'danh mục');
  if (Boolean(before.archivedAt) === archived) return before;
  if (archived) {
    const [{ n }] = (await tx
      .select({ n: count() })
      .from(schema.products)
      .where(and(eq(schema.products.categoryId, id), isNull(schema.products.archivedAt)))) as [
      { n: number },
    ];
    if (n > 0) {
      throw new AppError(
        'CONFLICT',
        `Danh mục còn ${n} món đang bán. Lưu trữ hoặc chuyển các món đó trước.`,
      );
    }
  } else {
    await assertNameFree(tx, schema.categories, before.name, 'Danh mục', undefined, id);
  }
  const [after] = await tx
    .update(schema.categories)
    .set({ archivedAt: archived ? ctx.now : null, updatedAt: ctx.now })
    .where(eq(schema.categories.id, id))
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    archived ? 'CATEGORY_ARCHIVE' : 'CATEGORY_UNARCHIVE',
    'category',
    id,
    snapCategory(before),
    snapCategory(after!),
  );
  return after!;
}

// ── ordering (O-02 drag & drop, sizes, options) ──────────────────────────────

const ORDERABLE = {
  category: { table: schema.categories, entity: 'category', parent: null, parentKey: null },
  product: {
    table: schema.products,
    entity: 'product',
    parent: schema.products.categoryId,
    parentKey: 'categoryId',
  },
  variant: {
    table: schema.productVariants,
    entity: 'product_variant',
    parent: schema.productVariants.productId,
    parentKey: 'productId',
  },
  modifier: {
    table: schema.modifiers,
    entity: 'modifier',
    parent: schema.modifiers.optionGroupId,
    parentKey: 'optionGroupId',
  },
} as const;
export type OrderableKind = keyof typeof ORDERABLE;

/** Saves a new display order. `ids` must be all active rows of one parent (REQ-PRD-01, REQ-PRD-09). */
export async function reorder(tx: Tx, ctx: Ctx, actor: Actor, kind: OrderableKind, ids: string[]) {
  const { table, entity, parent, parentKey } = ORDERABLE[kind];
  if (ids.length === 0 || new Set(ids).size !== ids.length)
    throw new AppError('VALIDATION', 'Danh sách sắp xếp không hợp lệ.');
  const rows = (await tx.select().from(table).where(inArray(table.id, ids)).for('update')) as {
    id: string;
    sortOrder: number;
    archivedAt: Date | null;
    [k: string]: unknown;
  }[];
  if (rows.length !== ids.length || rows.some((r) => r.archivedAt)) {
    throw new AppError('VALIDATION', 'Danh sách sắp xếp có mục không tồn tại hoặc đã lưu trữ.');
  }
  const parentId = parentKey ? rows[0]![parentKey] : null;
  if (parentKey && rows.some((r) => r[parentKey] !== parentId)) {
    throw new AppError('VALIDATION', 'Chỉ sắp xếp các mục cùng một nhóm.');
  }
  const [{ n }] = (await tx
    .select({ n: count() })
    .from(table)
    .where(and(isNull(table.archivedAt), parent ? eq(parent, parentId as string) : undefined))) as [
    { n: number },
  ];
  if (n !== ids.length)
    throw new AppError('VALIDATION', 'Danh sách sắp xếp phải gồm đủ mọi mục đang dùng.');
  const before = [...rows].sort((a, b) => a.sortOrder - b.sortOrder).map((r) => r.id);
  for (const [i, id] of ids.entries()) {
    await tx.update(table).set({ sortOrder: i, updatedAt: ctx.now }).where(eq(table.id, id));
  }
  await audit(
    tx,
    ctx,
    actor,
    'CATALOG_REORDER',
    entity,
    (parentId as string | null) ?? 'all',
    { order: before },
    { order: ids },
  );
  return { ids };
}

// ── products and sizes (O-03, O-04) ──────────────────────────────────────────

async function activeCategory(tx: Tx, id: string): Promise<CategoryRow> {
  const [c] = await tx.select().from(schema.categories).where(eq(schema.categories.id, id));
  if (!c || c.archivedAt)
    throw new AppError('VALIDATION', 'Danh mục không tồn tại hoặc đã lưu trữ.', {
      field: 'categoryId',
    });
  return c;
}

export interface VariantInput {
  name?: string | null;
  price: number;
}

export interface CreateProductInput {
  categoryId: string;
  name: string;
  description?: string | null;
  isFeatured?: boolean;
  imageKey?: string | null;
  /** REQ-PRD-03: at least one. One nameless variant = product without sizes ("Mặc định"). */
  variants: VariantInput[];
}

function normalizeVariants(variants: VariantInput[]): { name: string; price: number }[] {
  if (variants.length === 0)
    throw new AppError('VALIDATION', 'Món cần ít nhất một size có giá.', { field: 'variants' });
  const out = variants.map((v, i) => ({
    name: v.name?.trim()
      ? name(v.name, `variants.${i}.name`)
      : variants.length === 1
        ? DEFAULT_VARIANT_NAME
        : name('', `variants.${i}.name`),
    price: price(v.price, `variants.${i}.price`),
  }));
  if (new Set(out.map((v) => v.name.toLowerCase())).size !== out.length) {
    throw new AppError('VALIDATION', 'Hai size trùng tên.', { field: 'variants' });
  }
  return out;
}

export async function createProduct(tx: Tx, ctx: Ctx, actor: Actor, input: CreateProductInput) {
  await activeCategory(tx, input.categoryId);
  const n = name(input.name);
  await assertNameFree(tx, schema.products, n, 'Món');
  const variants = normalizeVariants(input.variants);
  const [p] = await tx
    .insert(schema.products)
    .values({
      categoryId: input.categoryId,
      name: n,
      description: description(input.description),
      imageKey: input.imageKey ?? null,
      isFeatured: input.isFeatured ?? false,
      sortOrder: await nextSort(
        tx,
        schema.products.sortOrder,
        eq(schema.products.categoryId, input.categoryId),
      ),
      createdAt: ctx.now,
      updatedAt: ctx.now,
    })
    .returning();
  const vs = await tx
    .insert(schema.productVariants)
    .values(
      variants.map((v, i) => ({
        productId: p!.id,
        name: v.name,
        price: v.price,
        sortOrder: i,
        createdAt: ctx.now,
        updatedAt: ctx.now,
      })),
    )
    .returning();
  await audit(tx, ctx, actor, 'PRODUCT_CREATE', 'product', p!.id, undefined, {
    ...snapProduct(p!),
    variants: vs.map(snapVariant),
  });
  return p!;
}

export interface UpdateProductInput {
  categoryId?: string;
  name?: string;
  description?: string | null;
  isFeatured?: boolean;
  /** null removes the photo. */
  imageKey?: string | null;
}

export async function updateProduct(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  input: UpdateProductInput,
) {
  const before = await lockRow<ProductRow>(tx, schema.products, id, 'món');
  const patch: Partial<typeof schema.products.$inferInsert> = { updatedAt: ctx.now };
  if (input.categoryId !== undefined && input.categoryId !== before.categoryId) {
    await activeCategory(tx, input.categoryId);
    patch.categoryId = input.categoryId;
    patch.sortOrder = await nextSort(
      tx,
      schema.products.sortOrder,
      eq(schema.products.categoryId, input.categoryId),
    );
  }
  if (input.name !== undefined) {
    patch.name = name(input.name);
    if (!before.archivedAt)
      await assertNameFree(tx, schema.products, patch.name, 'Món', undefined, id);
  }
  if (input.description !== undefined) patch.description = description(input.description);
  if (input.isFeatured !== undefined) patch.isFeatured = input.isFeatured;
  if (input.imageKey !== undefined) patch.imageKey = input.imageKey;
  const [after] = await tx
    .update(schema.products)
    .set(patch)
    .where(eq(schema.products.id, id))
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    'PRODUCT_UPDATE',
    'product',
    id,
    snapProduct(before),
    snapProduct(after!),
  );
  return after!;
}

/** REQ-PRD-08: archived products leave the menu; old orders keep their snapshot (INV-02). */
export async function setProductArchived(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  archived: boolean,
) {
  const before = await lockRow<ProductRow>(tx, schema.products, id, 'món');
  if (Boolean(before.archivedAt) === archived) return before;
  if (!archived) {
    await activeCategory(tx, before.categoryId);
    await assertNameFree(tx, schema.products, before.name, 'Món', undefined, id);
  }
  const [after] = await tx
    .update(schema.products)
    .set({ archivedAt: archived ? ctx.now : null, updatedAt: ctx.now })
    .where(eq(schema.products.id, id))
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    archived ? 'PRODUCT_ARCHIVE' : 'PRODUCT_UNARCHIVE',
    'product',
    id,
    snapProduct(before),
    snapProduct(after!),
  );
  return after!;
}

export async function addVariant(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  productId: string,
  input: { name: string; price: number },
) {
  const product = await lockRow<ProductRow>(tx, schema.products, productId, 'món');
  const n = name(input.name);
  await assertNameFree(
    tx,
    schema.productVariants,
    n,
    'Size',
    eq(schema.productVariants.productId, product.id),
  );
  const [v] = await tx
    .insert(schema.productVariants)
    .values({
      productId,
      name: n,
      price: price(input.price, 'price'),
      sortOrder: await nextSort(
        tx,
        schema.productVariants.sortOrder,
        eq(schema.productVariants.productId, productId),
      ),
      createdAt: ctx.now,
      updatedAt: ctx.now,
    })
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    'VARIANT_CREATE',
    'product_variant',
    v!.id,
    undefined,
    snapVariant(v!),
  );
  return v!;
}

/** REQ-PRD-07: only OWNER (route permission); a price change is audited as VARIANT_PRICE_CHANGE. */
export async function updateVariant(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  input: { name?: string; price?: number },
) {
  const before = await lockRow<VariantRow>(tx, schema.productVariants, id, 'size');
  const patch: Partial<typeof schema.productVariants.$inferInsert> = { updatedAt: ctx.now };
  if (input.name !== undefined) {
    patch.name = name(input.name);
    if (!before.archivedAt) {
      await assertNameFree(
        tx,
        schema.productVariants,
        patch.name,
        'Size',
        eq(schema.productVariants.productId, before.productId),
        id,
      );
    }
  }
  if (input.price !== undefined) patch.price = price(input.price, 'price');
  const [after] = await tx
    .update(schema.productVariants)
    .set(patch)
    .where(eq(schema.productVariants.id, id))
    .returning();
  const priceChanged = after!.price !== before.price;
  await audit(
    tx,
    ctx,
    actor,
    priceChanged ? 'VARIANT_PRICE_CHANGE' : 'VARIANT_UPDATE',
    'product_variant',
    id,
    snapVariant(before),
    snapVariant(after!),
  );
  return after!;
}

/** REQ-PRD-03: the last active size of a product cannot be archived. */
export async function setVariantArchived(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  archived: boolean,
) {
  const before = await lockRow<VariantRow>(tx, schema.productVariants, id, 'size');
  if (Boolean(before.archivedAt) === archived) return before;
  if (archived) {
    const [{ n }] = (await tx
      .select({ n: count() })
      .from(schema.productVariants)
      .where(
        and(
          eq(schema.productVariants.productId, before.productId),
          isNull(schema.productVariants.archivedAt),
        ),
      )) as [{ n: number }];
    if (n <= 1)
      throw new AppError(
        'CONFLICT',
        'Món phải còn ít nhất một size. Thêm size khác trước hoặc lưu trữ cả món.',
      );
  } else {
    await assertNameFree(
      tx,
      schema.productVariants,
      before.name,
      'Size',
      eq(schema.productVariants.productId, before.productId),
      id,
    );
  }
  const [after] = await tx
    .update(schema.productVariants)
    .set({ archivedAt: archived ? ctx.now : null, updatedAt: ctx.now })
    .where(eq(schema.productVariants.id, id))
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    archived ? 'VARIANT_ARCHIVE' : 'VARIANT_UNARCHIVE',
    'product_variant',
    id,
    snapVariant(before),
    snapVariant(after!),
  );
  return after!;
}

/** O-04: the product's option groups, in display order (REQ-PRD-04). Replaces the whole list. */
export async function setProductOptionGroups(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  productId: string,
  groupIds: string[],
) {
  await lockRow<ProductRow>(tx, schema.products, productId, 'món');
  if (new Set(groupIds).size !== groupIds.length)
    throw new AppError('VALIDATION', 'Một nhóm tùy chọn bị chọn hai lần.');
  if (groupIds.length) {
    const found = await tx
      .select({ id: schema.optionGroups.id })
      .from(schema.optionGroups)
      .where(
        and(inArray(schema.optionGroups.id, groupIds), isNull(schema.optionGroups.archivedAt)),
      );
    if (found.length !== groupIds.length)
      throw new AppError('VALIDATION', 'Có nhóm tùy chọn không tồn tại hoặc đã lưu trữ.');
  }
  const before = await tx
    .select({ id: schema.productOptionGroups.optionGroupId })
    .from(schema.productOptionGroups)
    .where(eq(schema.productOptionGroups.productId, productId))
    .orderBy(asc(schema.productOptionGroups.sortOrder));
  // Link rows are configuration, not transaction data (INV-03/04 do not cover them); history is in the audit log.
  await tx
    .delete(schema.productOptionGroups)
    .where(eq(schema.productOptionGroups.productId, productId));
  if (groupIds.length) {
    await tx.insert(schema.productOptionGroups).values(
      groupIds.map((optionGroupId, sortOrder) => ({
        productId,
        optionGroupId,
        sortOrder,
        createdAt: ctx.now,
      })),
    );
  }
  await audit(
    tx,
    ctx,
    actor,
    'PRODUCT_OPTION_GROUPS_SET',
    'product',
    productId,
    { optionGroupIds: before.map((b) => b.id) },
    { optionGroupIds: groupIds },
  );
  return { optionGroupIds: groupIds };
}

/**
 * O-04 single save: the whole edit screen — info, photo, sizes, option groups — in one
 * transaction, so a half-saved product is impossible (Review 6.12: the owner edits several
 * cards then presses "Lưu" once). Each part still writes its own audit rows (INV-06), so a
 * price change is still findable as VARIANT_PRICE_CHANGE (REQ-PRD-07).
 */
export interface SaveProductInput extends UpdateProductInput {
  /**
   * The sizes the product should have after the save, in display order. A row with an `id`
   * updates (and unarchives) that size; a row without one is added; any active size left out
   * is archived (INV-03/04 — nothing is deleted).
   */
  variants?: { id?: string; name: string; price: number }[];
  /** The option groups the product should have, in display order. Replaces the whole list. */
  optionGroupIds?: string[];
}

async function saveVariants(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  productId: string,
  rows: NonNullable<SaveProductInput['variants']>,
) {
  const existing = (await tx
    .select()
    .from(schema.productVariants)
    .where(eq(schema.productVariants.productId, productId))
    .orderBy(asc(schema.productVariants.sortOrder))) as VariantRow[];
  const byId = new Map(existing.map((v) => [v.id, v]));
  const keep = new Set<string>();
  for (const row of rows) {
    if (row.id === undefined) continue;
    if (!byId.has(row.id)) throw new AppError('VALIDATION', 'Size không thuộc món này.');
    if (keep.has(row.id)) throw new AppError('VALIDATION', 'Một size bị gửi hai lần.');
    keep.add(row.id);
  }
  // Renames first, then new sizes, then the ones dropped from the list: that way a rename frees
  // its old name before it is reused, and archiving never hits "the last active size" by accident.
  for (const row of rows) {
    if (row.id === undefined) continue;
    const before = byId.get(row.id)!;
    if (before.archivedAt) await setVariantArchived(tx, ctx, actor, row.id, false);
    if (row.name !== before.name || row.price !== before.price)
      await updateVariant(tx, ctx, actor, row.id, { name: row.name, price: row.price });
  }
  const ids: string[] = [];
  for (const row of rows) {
    ids.push(row.id ?? (await addVariant(tx, ctx, actor, productId, row)).id);
  }
  for (const v of existing) {
    if (!v.archivedAt && !keep.has(v.id)) await setVariantArchived(tx, ctx, actor, v.id, true);
  }
  const wasOrder = existing.filter((v) => keep.has(v.id)).map((v) => v.id);
  const isOrder = ids.filter((id) => keep.has(id));
  if (ids.length > 1 && wasOrder.join() !== isOrder.join())
    await reorder(tx, ctx, actor, 'variant', ids);
}

export async function saveProduct(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  input: SaveProductInput,
) {
  const { variants, optionGroupIds, ...info } = input;
  await updateProduct(tx, ctx, actor, id, info);
  if (variants) await saveVariants(tx, ctx, actor, id, variants);
  if (optionGroupIds) await setProductOptionGroups(tx, ctx, actor, id, optionGroupIds);
}

// ── option groups and modifiers (O-05) ───────────────────────────────────────

export interface OptionGroupInput {
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
}

function groupConfig(input: Pick<OptionGroupInput, 'isRequired' | 'minSelect' | 'maxSelect'>) {
  const err = validateOptionGroupConfig(input);
  if (err) throw new AppError('VALIDATION', err, { field: 'minSelect' });
  return { isRequired: input.isRequired, minSelect: input.minSelect, maxSelect: input.maxSelect };
}

export async function createOptionGroup(tx: Tx, ctx: Ctx, actor: Actor, input: OptionGroupInput) {
  const n = name(input.name);
  await assertNameFree(tx, schema.optionGroups, n, 'Nhóm tùy chọn');
  const [g] = await tx
    .insert(schema.optionGroups)
    .values({ name: n, ...groupConfig(input), createdAt: ctx.now, updatedAt: ctx.now })
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    'OPTION_GROUP_CREATE',
    'option_group',
    g!.id,
    undefined,
    snapGroup(g!),
  );
  return g!;
}

/** REQ-PRD-04: one edit applies to every product that uses the group. */
export async function updateOptionGroup(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  input: Partial<OptionGroupInput>,
) {
  const before = await lockRow<GroupRow>(tx, schema.optionGroups, id, 'nhóm tùy chọn');
  const patch: Partial<typeof schema.optionGroups.$inferInsert> = { updatedAt: ctx.now };
  if (input.name !== undefined) {
    patch.name = name(input.name);
    if (!before.archivedAt)
      await assertNameFree(tx, schema.optionGroups, patch.name, 'Nhóm tùy chọn', undefined, id);
  }
  Object.assign(
    patch,
    groupConfig({
      isRequired: input.isRequired ?? before.isRequired,
      minSelect: input.minSelect ?? before.minSelect,
      maxSelect: input.maxSelect ?? before.maxSelect,
    }),
  );
  const [after] = await tx
    .update(schema.optionGroups)
    .set(patch)
    .where(eq(schema.optionGroups.id, id))
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    'OPTION_GROUP_UPDATE',
    'option_group',
    id,
    snapGroup(before),
    snapGroup(after!),
  );
  return after!;
}

/** A shared group still used by products on the menu cannot be archived; detach it first. */
export async function setOptionGroupArchived(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  archived: boolean,
) {
  const before = await lockRow<GroupRow>(tx, schema.optionGroups, id, 'nhóm tùy chọn');
  if (Boolean(before.archivedAt) === archived) return before;
  if (archived) {
    const users = await tx
      .select({ name: schema.products.name })
      .from(schema.productOptionGroups)
      .innerJoin(schema.products, eq(schema.products.id, schema.productOptionGroups.productId))
      .where(
        and(eq(schema.productOptionGroups.optionGroupId, id), isNull(schema.products.archivedAt)),
      );
    if (users.length) {
      const list = users
        .slice(0, 5)
        .map((u) => u.name)
        .join(', ');
      throw new AppError(
        'CONFLICT',
        `Nhóm đang dùng cho ${users.length} món (${list}${users.length > 5 ? '…' : ''}). Bỏ nhóm khỏi các món đó trước.`,
      );
    }
  } else {
    await assertNameFree(tx, schema.optionGroups, before.name, 'Nhóm tùy chọn', undefined, id);
  }
  const [after] = await tx
    .update(schema.optionGroups)
    .set({ archivedAt: archived ? ctx.now : null, updatedAt: ctx.now })
    .where(eq(schema.optionGroups.id, id))
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    archived ? 'OPTION_GROUP_ARCHIVE' : 'OPTION_GROUP_UNARCHIVE',
    'option_group',
    id,
    snapGroup(before),
    snapGroup(after!),
  );
  return after!;
}

export async function addModifier(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  groupId: string,
  input: { name: string; priceDelta: number },
) {
  const g = await lockRow<GroupRow>(tx, schema.optionGroups, groupId, 'nhóm tùy chọn');
  if (g.archivedAt) throw new AppError('CONFLICT', 'Nhóm đã lưu trữ.');
  const n = name(input.name);
  await assertNameFree(
    tx,
    schema.modifiers,
    n,
    'Tùy chọn',
    eq(schema.modifiers.optionGroupId, groupId),
  );
  const [m] = await tx
    .insert(schema.modifiers)
    .values({
      optionGroupId: groupId,
      name: n,
      priceDelta: price(input.priceDelta, 'priceDelta'),
      sortOrder: await nextSort(
        tx,
        schema.modifiers.sortOrder,
        eq(schema.modifiers.optionGroupId, groupId),
      ),
      createdAt: ctx.now,
      updatedAt: ctx.now,
    })
    .returning();
  await audit(tx, ctx, actor, 'MODIFIER_CREATE', 'modifier', m!.id, undefined, snapModifier(m!));
  return m!;
}

export async function updateModifier(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  input: { name?: string; priceDelta?: number },
) {
  const before = await lockRow<ModifierRow>(tx, schema.modifiers, id, 'tùy chọn');
  const patch: Partial<typeof schema.modifiers.$inferInsert> = { updatedAt: ctx.now };
  if (input.name !== undefined) {
    patch.name = name(input.name);
    if (!before.archivedAt) {
      await assertNameFree(
        tx,
        schema.modifiers,
        patch.name,
        'Tùy chọn',
        eq(schema.modifiers.optionGroupId, before.optionGroupId),
        id,
      );
    }
  }
  if (input.priceDelta !== undefined) patch.priceDelta = price(input.priceDelta, 'priceDelta');
  const [after] = await tx
    .update(schema.modifiers)
    .set(patch)
    .where(eq(schema.modifiers.id, id))
    .returning();
  const priceChanged = after!.priceDelta !== before.priceDelta;
  await audit(
    tx,
    ctx,
    actor,
    priceChanged ? 'MODIFIER_PRICE_CHANGE' : 'MODIFIER_UPDATE',
    'modifier',
    id,
    snapModifier(before),
    snapModifier(after!),
  );
  return after!;
}

export async function setModifierArchived(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  archived: boolean,
) {
  const before = await lockRow<ModifierRow>(tx, schema.modifiers, id, 'tùy chọn');
  if (Boolean(before.archivedAt) === archived) return before;
  if (!archived) {
    await assertNameFree(
      tx,
      schema.modifiers,
      before.name,
      'Tùy chọn',
      eq(schema.modifiers.optionGroupId, before.optionGroupId),
      id,
    );
  }
  const [after] = await tx
    .update(schema.modifiers)
    .set({ archivedAt: archived ? ctx.now : null, updatedAt: ctx.now })
    .where(eq(schema.modifiers.id, id))
    .returning();
  await audit(
    tx,
    ctx,
    actor,
    archived ? 'MODIFIER_ARCHIVE' : 'MODIFIER_UNARCHIVE',
    'modifier',
    id,
    snapModifier(before),
    snapModifier(after!),
  );
  return after!;
}

// ── availability (REQ-PRD-06): OWNER and STAFF ───────────────────────────────

const AVAILABILITY = {
  product: { table: schema.products, entity: 'product', what: 'món' },
  variant: { table: schema.productVariants, entity: 'product_variant', what: 'size' },
  modifier: { table: schema.modifiers, entity: 'modifier', what: 'tùy chọn' },
} as const;
export type AvailabilityKind = keyof typeof AVAILABILITY;

export async function setAvailability(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  kind: AvailabilityKind,
  id: string,
  isAvailable: boolean,
) {
  const { table, entity, what } = AVAILABILITY[kind];
  const before = await lockRow<{
    id: string;
    name: string;
    isAvailable: boolean;
    archivedAt: Date | null;
  }>(tx, table, id, what);
  if (before.archivedAt)
    throw new AppError('CONFLICT', `${what[0]!.toUpperCase()}${what.slice(1)} đã lưu trữ.`);
  if (before.isAvailable === isAvailable) return { id, isAvailable };
  await tx.update(table).set({ isAvailable, updatedAt: ctx.now }).where(eq(table.id, id));
  await audit(
    tx,
    ctx,
    actor,
    'AVAILABILITY_CHANGE',
    entity,
    id,
    { name: before.name, isAvailable: before.isAvailable },
    { name: before.name, isAvailable },
  );
  return { id, isAvailable };
}
