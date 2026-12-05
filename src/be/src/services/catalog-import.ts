import { count } from 'drizzle-orm';
import { schema } from '@tcoffee/db';
import { writeAudit, type Actor } from './audit';
import {
  addModifier,
  createCategory,
  createOptionGroup,
  createProduct,
  setProductOptionGroups,
  type VariantInput,
} from './catalog-admin';
import type { Ctx, Tx } from './context';
import { AppError } from './errors';

/** Initial menu (D-05…D-07, `infra/initial-menu`). Names refer to each other; order = display order. */
export interface CatalogImport {
  categories: { name: string }[];
  products: {
    category: string;
    name: string;
    description?: string | null;
    isFeatured?: boolean;
    imageKey?: string | null;
    variants: VariantInput[];
  }[];
  optionGroups: {
    name: string;
    isRequired: boolean;
    minSelect: number;
    maxSelect: number;
    modifiers: { name: string; priceDelta: number }[];
  }[];
  /** Product name → its option group names, in display order. */
  productOptionGroups: { product: string; optionGroups: string[] }[];
}

/**
 * Loads the whole initial menu in ONE transaction, only into an empty catalog. Each row goes
 * through the same service as the admin screens (same rules, one audit row each), plus a
 * CATALOG_IMPORT summary row. Any error → nothing is saved; the message names the item.
 */
export async function importCatalog(tx: Tx, ctx: Ctx, actor: Actor, data: CatalogImport) {
  const [{ n }] = (await tx.select({ n: count() }).from(schema.categories)) as [{ n: number }];
  if (n > 0)
    throw new AppError(
      'CONFLICT',
      'Đã có thực đơn. Lệnh nạp chỉ dùng cho lần đầu; hãy sửa trên màn quản lý thực đơn.',
    );

  const at = async <T>(where: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof AppError)
        throw new AppError(err.code, `${where}: ${err.message}`, { ...err.details, item: where });
      throw err;
    }
  };
  const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

  const categoryIds = new Map<string, string>();
  for (const c of data.categories) {
    const row = await at(`Danh mục "${c.name}"`, () => createCategory(tx, ctx, actor, c));
    categoryIds.set(key(c.name), row.id);
  }
  const productIds = new Map<string, string>();
  for (const p of data.products) {
    const categoryId = categoryIds.get(key(p.category));
    if (!categoryId)
      throw new AppError('VALIDATION', `Món "${p.name}": không có danh mục "${p.category}".`, {
        item: p.name,
      });
    const row = await at(`Món "${p.name}"`, () =>
      createProduct(tx, ctx, actor, { ...p, categoryId }),
    );
    productIds.set(key(p.name), row.id);
  }
  const groupIds = new Map<string, string>();
  for (const g of data.optionGroups) {
    const row = await at(`Nhóm "${g.name}"`, () => createOptionGroup(tx, ctx, actor, g));
    groupIds.set(key(g.name), row.id);
    for (const m of g.modifiers) {
      await at(`Nhóm "${g.name}", tùy chọn "${m.name}"`, () =>
        addModifier(tx, ctx, actor, row.id, m),
      );
    }
  }
  for (const link of data.productOptionGroups) {
    const productId = productIds.get(key(link.product));
    if (!productId)
      throw new AppError('VALIDATION', `Gán nhóm: không có món "${link.product}".`, {
        item: link.product,
      });
    const ids = link.optionGroups.map((g) => {
      const id = groupIds.get(key(g));
      if (!id)
        throw new AppError('VALIDATION', `Gán nhóm cho "${link.product}": không có nhóm "${g}".`, {
          item: link.product,
        });
      return id;
    });
    await at(`Gán nhóm cho "${link.product}"`, () =>
      setProductOptionGroups(tx, ctx, actor, productId, ids),
    );
  }

  const summary = {
    categories: data.categories.length,
    products: data.products.length,
    variants: data.products.reduce((s, p) => s + p.variants.length, 0),
    optionGroups: data.optionGroups.length,
    modifiers: data.optionGroups.reduce((s, g) => s + g.modifiers.length, 0),
    images: data.products.filter((p) => p.imageKey).length,
  };
  await writeAudit(
    tx,
    actor,
    { action: 'CATALOG_IMPORT', entityType: 'catalog', entityId: 'initial-menu', after: summary },
    ctx.now,
  );
  return summary;
}
