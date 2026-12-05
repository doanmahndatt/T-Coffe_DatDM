import { and, asc, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import { schema } from '@tcoffee/db';
import { optionGroupWarnings } from '../domain/catalog';
import type { Executor } from './context';
import { AppError } from './errors';

/** Turns an R2 object key into a URL for the browser (public bucket, REQ-NFR-41). */
export type MediaUrl = (key: string) => string;

type CategoryRow = typeof schema.categories.$inferSelect;
type ProductRow = typeof schema.products.$inferSelect;
type VariantRow = typeof schema.productVariants.$inferSelect;
type GroupRow = typeof schema.optionGroups.$inferSelect;
type ModifierRow = typeof schema.modifiers.$inferSelect;

const variantView = (v: VariantRow) => ({
  id: v.id,
  name: v.name,
  price: v.price,
  isAvailable: v.isAvailable,
  sortOrder: v.sortOrder,
  archivedAt: v.archivedAt,
});
const modifierView = (m: ModifierRow) => ({
  id: m.id,
  name: m.name,
  priceDelta: m.priceDelta,
  isAvailable: m.isAvailable,
  sortOrder: m.sortOrder,
  archivedAt: m.archivedAt,
});

// ── Admin (O-02…O-05) ────────────────────────────────────────────────────────

export async function listCategories(db: Executor, includeArchived: boolean) {
  const rows = await db
    .select({
      category: schema.categories,
      activeProducts:
        sql<number>`count(${schema.products.id}) filter (where ${schema.products.archivedAt} is null)`.mapWith(
          Number,
        ),
      availableProducts:
        sql<number>`count(${schema.products.id}) filter (where ${schema.products.archivedAt} is null and ${schema.products.isAvailable})`.mapWith(
          Number,
        ),
    })
    .from(schema.categories)
    .leftJoin(schema.products, eq(schema.products.categoryId, schema.categories.id))
    .where(includeArchived ? undefined : isNull(schema.categories.archivedAt))
    .groupBy(schema.categories.id)
    .orderBy(
      sql`${schema.categories.archivedAt} is not null`,
      asc(schema.categories.sortOrder),
      asc(schema.categories.name),
    );
  return rows.map((r) => ({
    id: r.category.id,
    name: r.category.name,
    sortOrder: r.category.sortOrder,
    archivedAt: r.category.archivedAt,
    activeProducts: r.activeProducts,
    availableProducts: r.availableProducts,
  }));
}

async function variantsOf(db: Executor, productIds: string[], includeArchived: boolean) {
  if (productIds.length === 0) return new Map<string, VariantRow[]>();
  const rows = await db
    .select()
    .from(schema.productVariants)
    .where(
      and(
        inArray(schema.productVariants.productId, productIds),
        includeArchived ? undefined : isNull(schema.productVariants.archivedAt),
      ),
    )
    .orderBy(asc(schema.productVariants.sortOrder), asc(schema.productVariants.createdAt));
  const map = new Map<string, VariantRow[]>();
  for (const v of rows) map.set(v.productId, [...(map.get(v.productId) ?? []), v]);
  return map;
}

function productView(
  p: ProductRow,
  category: CategoryRow,
  variants: VariantRow[],
  mediaUrl: MediaUrl,
) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    categoryId: p.categoryId,
    categoryName: category.name,
    imageKey: p.imageKey,
    imageUrl: p.imageKey ? mediaUrl(p.imageKey) : null,
    isAvailable: p.isAvailable,
    isFeatured: p.isFeatured,
    sortOrder: p.sortOrder,
    archivedAt: p.archivedAt,
    variants: variants.map(variantView),
  };
}

/** O-03 (OWNER) and the STAFF availability screen: every product with its sizes. */
export async function listProducts(
  db: Executor,
  mediaUrl: MediaUrl,
  opts: { includeArchived: boolean },
) {
  const rows = await db
    .select({ p: schema.products, c: schema.categories })
    .from(schema.products)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.products.categoryId))
    .where(opts.includeArchived ? undefined : isNull(schema.products.archivedAt))
    .orderBy(
      asc(schema.categories.sortOrder),
      asc(schema.products.sortOrder),
      asc(schema.products.name),
    );
  const variants = await variantsOf(
    db,
    rows.map((r) => r.p.id),
    false,
  );
  return rows.map((r) => productView(r.p, r.c, variants.get(r.p.id) ?? [], mediaUrl));
}

/** O-04: one product with all sizes (archived too) and its option groups in order. */
export async function getProduct(db: Executor, mediaUrl: MediaUrl, id: string) {
  const [row] = await db
    .select({ p: schema.products, c: schema.categories })
    .from(schema.products)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.products.categoryId))
    .where(eq(schema.products.id, id));
  if (!row) throw new AppError('NOT_FOUND', 'Không tìm thấy món.');
  const variants = (await variantsOf(db, [id], true)).get(id) ?? [];
  const groups = await db
    .select({ g: schema.optionGroups, sortOrder: schema.productOptionGroups.sortOrder })
    .from(schema.productOptionGroups)
    .innerJoin(
      schema.optionGroups,
      eq(schema.optionGroups.id, schema.productOptionGroups.optionGroupId),
    )
    .where(eq(schema.productOptionGroups.productId, id))
    .orderBy(asc(schema.productOptionGroups.sortOrder));
  return {
    ...productView(row.p, row.c, variants, mediaUrl),
    optionGroups: groups.map(({ g }) => ({
      id: g.id,
      name: g.name,
      isRequired: g.isRequired,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      archivedAt: g.archivedAt,
    })),
  };
}

/** O-05: shared option groups with their modifiers, how many products use them, and warnings. */
export async function listOptionGroups(db: Executor, includeArchived: boolean) {
  const groups = await db
    .select()
    .from(schema.optionGroups)
    .where(includeArchived ? undefined : isNull(schema.optionGroups.archivedAt))
    .orderBy(sql`${schema.optionGroups.archivedAt} is not null`, asc(schema.optionGroups.name));
  if (groups.length === 0) return [];
  const ids = groups.map((g) => g.id);
  const mods = await db
    .select()
    .from(schema.modifiers)
    .where(inArray(schema.modifiers.optionGroupId, ids))
    .orderBy(
      sql`${schema.modifiers.archivedAt} is not null`,
      asc(schema.modifiers.sortOrder),
      asc(schema.modifiers.createdAt),
    );
  const usage = await db
    .select({ groupId: schema.productOptionGroups.optionGroupId, n: count() })
    .from(schema.productOptionGroups)
    .innerJoin(schema.products, eq(schema.products.id, schema.productOptionGroups.productId))
    .where(
      and(
        inArray(schema.productOptionGroups.optionGroupId, ids),
        isNull(schema.products.archivedAt),
      ),
    )
    .groupBy(schema.productOptionGroups.optionGroupId);
  return groups.map((g: GroupRow) => {
    const all = mods.filter((m) => m.optionGroupId === g.id);
    const own = all.filter((m) => !m.archivedAt);
    return {
      id: g.id,
      name: g.name,
      isRequired: g.isRequired,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      archivedAt: g.archivedAt,
      productCount: usage.find((u) => u.groupId === g.id)?.n ?? 0,
      /** Archived modifiers come last so O-05 can restore them; clients filter on `archivedAt`. */
      modifiers: all.map(modifierView),
      warnings: optionGroupWarnings(g, own.length, own.filter((m) => m.isAvailable).length),
    };
  });
}

// ── Guest menu (REQ-PRD-09) ──────────────────────────────────────────────────

/**
 * Menu for guests and staff: only non-archived rows (REQ-PRD-08), in display order. Out-of-stock
 * items stay in the list with `isAvailable: false` so the UI can grey them out (REQ-PRD-06).
 * A product is listed only if it has at least one active size and its category is active.
 */
export async function getMenu(db: Executor, mediaUrl: MediaUrl) {
  const cats = await db
    .select()
    .from(schema.categories)
    .where(isNull(schema.categories.archivedAt))
    .orderBy(asc(schema.categories.sortOrder), asc(schema.categories.name));
  const prods = await db
    .select()
    .from(schema.products)
    .where(isNull(schema.products.archivedAt))
    .orderBy(asc(schema.products.sortOrder), asc(schema.products.name));
  const variants = await variantsOf(
    db,
    prods.map((p) => p.id),
    false,
  );
  const links = prods.length
    ? await db
        .select({ link: schema.productOptionGroups, g: schema.optionGroups })
        .from(schema.productOptionGroups)
        .innerJoin(
          schema.optionGroups,
          eq(schema.optionGroups.id, schema.productOptionGroups.optionGroupId),
        )
        .where(
          and(
            inArray(
              schema.productOptionGroups.productId,
              prods.map((p) => p.id),
            ),
            isNull(schema.optionGroups.archivedAt),
          ),
        )
        .orderBy(asc(schema.productOptionGroups.sortOrder))
    : [];
  const groupIds = [...new Set(links.map((l) => l.g.id))];
  const mods = groupIds.length
    ? await db
        .select()
        .from(schema.modifiers)
        .where(
          and(
            inArray(schema.modifiers.optionGroupId, groupIds),
            isNull(schema.modifiers.archivedAt),
          ),
        )
        .orderBy(asc(schema.modifiers.sortOrder), asc(schema.modifiers.createdAt))
    : [];
  const groups = new Map(
    groupIds.map((id) => {
      const g = links.find((l) => l.g.id === id)!.g;
      return [
        id,
        {
          id: g.id,
          name: g.name,
          isRequired: g.isRequired,
          minSelect: g.minSelect,
          maxSelect: g.maxSelect,
          modifiers: mods
            .filter((m) => m.optionGroupId === id)
            .map((m) => ({
              id: m.id,
              name: m.name,
              priceDelta: m.priceDelta,
              isAvailable: m.isAvailable,
            })),
        },
      ];
    }),
  );

  const productsOut = prods
    .filter((p) => (variants.get(p.id) ?? []).length > 0)
    .map((p) => ({
      id: p.id,
      categoryId: p.categoryId,
      name: p.name,
      description: p.description,
      imageUrl: p.imageKey ? mediaUrl(p.imageKey) : null,
      isAvailable: p.isAvailable,
      isFeatured: p.isFeatured,
      variants: (variants.get(p.id) ?? []).map((v) => ({
        id: v.id,
        name: v.name,
        price: v.price,
        isAvailable: v.isAvailable,
      })),
      // A group with no active option has nothing to pick: hidden from guests (O-05 warns the OWNER).
      optionGroups: links
        .filter((l) => l.link.productId === p.id)
        .map((l) => groups.get(l.g.id)!)
        .filter((g) => g.modifiers.length > 0),
    }));
  const categories = cats
    .map((c) => ({
      id: c.id,
      name: c.name,
      products: productsOut.filter((p) => p.categoryId === c.id),
    }))
    .filter((c) => c.products.length > 0);
  return {
    categories,
    // "Nên thử" (REQ-PRD-10). "Bán chạy" needs closed shifts (product_sales_summary, Sprint 6).
    featuredProductIds: categories.flatMap((c) =>
      c.products.filter((p) => p.isFeatured).map((p) => p.id),
    ),
  };
}
