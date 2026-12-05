import { z } from 'zod';
import { MAX_DESCRIPTION_LENGTH, MAX_PRICE_VND } from '../domain/catalog';
import {
  ImageRejected,
  MAX_UPLOAD_BYTES,
  MENU_IMAGE_KEY_RE,
  mediaStore,
  menuImageKey,
  processMenuImage,
} from '../infra/media';
import {
  AppError,
  addModifier,
  addVariant,
  createCategory,
  createOptionGroup,
  createProduct,
  getMenu,
  getProduct,
  importCatalog,
  listCategories,
  listOptionGroups,
  listProducts,
  renameCategory,
  reorder,
  saveProduct,
  setAvailability,
  setCategoryArchived,
  setModifierArchived,
  setOptionGroupArchived,
  setProductArchived,
  setProductOptionGroups,
  setVariantArchived,
  updateModifier,
  updateOptionGroup,
  updateProduct,
  updateVariant,
} from '../services';
import { defineRoute } from './route';
import { idParam, parse, text, uuid } from './validate';

/**
 * Catalog API (SRS §5.1, O-02…O-05). OWNER manages (`catalog.manage`); OWNER and STAFF toggle
 * availability (`availability.toggle`, REQ-PRD-06, OWNER only since Review 6.12); STAFF reads
 * the same lists (`menu.view`) without editing; the guest menu needs no login
 * (REQ-PRD-09 — guests get their device session in Sprint 3). Every write is idempotent (INV-08).
 */

const mediaUrl = (key: string) => mediaStore().url(key);

/** INV-01 at the edge: integers only. 29000.5 or "29000" → 400. */
const vnd = z.number().int().min(0).max(MAX_PRICE_VND);
const name = text(200);
const imageKey = z.string().regex(MENU_IMAGE_KEY_RE).nullable();
const includeArchived = (r: { request: Request }) =>
  new URL(r.request.url).searchParams.get('archived') === '1';
const archivedBody = z.object({ archived: z.boolean() });

// ── Guest menu ────────────────────────────────────────────────────────────────

export const menu = defineRoute({ auth: 'none' }, async (r) => ({
  body: await getMenu(r.ctx.db, mediaUrl),
}));

// ── Categories (O-02) ─────────────────────────────────────────────────────────

export const categoriesList = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => ({
    body: { categories: await listCategories(r.ctx.db, includeArchived(r)) },
  }),
);

export const categoriesCreate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const input = parse(z.object({ name }), r.body);
    return r.idempotent(async (tx) => ({
      status: 201,
      body: { category: await createCategory(tx, r.ctx, r.actor, input) },
    }));
  },
);

export const categoriesUpdate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'danh mục');
    const input = parse(z.object({ name }), r.body);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { category: await renameCategory(tx, r.ctx, r.actor, id, input) },
    }));
  },
);

export const categoriesArchive = defineRoute(
  { auth: 'account', permission: 'category.archive' },
  async (r) => {
    const id = idParam(r, 'danh mục');
    const { archived } = parse(archivedBody, r.body);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { category: await setCategoryArchived(tx, r.ctx, r.actor, id, archived) },
    }));
  },
);

export const catalogReorder = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const input = parse(
      z.object({
        kind: z.enum(['category', 'product', 'variant', 'modifier']),
        ids: z.array(uuid).min(1).max(500),
      }),
      r.body,
    );
    return r.idempotent(async (tx) => ({
      status: 200,
      body: await reorder(tx, r.ctx, r.actor, input.kind, input.ids),
    }));
  },
);

// ── Products and sizes (O-03, O-04) ───────────────────────────────────────────

/** O-03 for OWNER (edits) and S-18 for STAFF (read-only prices and stock). */
export const productsList = defineRoute(
  { auth: 'account', permission: 'menu.view' },
  async (r) => ({
    body: {
      products: await listProducts(r.ctx.db, mediaUrl, { includeArchived: includeArchived(r) }),
    },
  }),
);

export const productsGet = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => ({
    body: { product: await getProduct(r.ctx.db, mediaUrl, idParam(r, 'món')) },
  }),
);

export const productsCreate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const input = parse(
      z.object({
        categoryId: uuid,
        name,
        description: text(MAX_DESCRIPTION_LENGTH * 2).nullish(),
        isFeatured: z.boolean().optional(),
        imageKey: imageKey.optional(),
        variants: z
          .array(z.object({ name: name.nullish(), price: vnd }))
          .min(1)
          .max(10),
      }),
      r.body,
    );
    return r.idempotent(async (tx) => {
      const p = await createProduct(tx, r.ctx, r.actor, input);
      return { status: 201, body: { product: { id: p.id } } };
    });
  },
);

export const productsUpdate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'món');
    const input = parse(
      z
        .object({
          categoryId: uuid.optional(),
          name: name.optional(),
          description: text(MAX_DESCRIPTION_LENGTH * 2).nullish(),
          isFeatured: z.boolean().optional(),
          imageKey: imageKey.optional(),
        })
        .strict(),
      r.body,
    );
    return r.idempotent(async (tx) => {
      await updateProduct(tx, r.ctx, r.actor, id, input);
      return { status: 200, body: { product: await getProduct(tx, mediaUrl, id) } };
    });
  },
);

/**
 * O-04 single save: the whole edit screen in one request and one transaction, so "Lưu" saves the
 * info, the photo, the sizes and the option groups together (Review 6.12). Omitted parts are left
 * alone; `variants` and `optionGroupIds` are full lists — what is missing from them gets archived
 * or unlinked.
 */
export const productsSave = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'món');
    const input = parse(
      z
        .object({
          categoryId: uuid.optional(),
          name: name.optional(),
          description: text(MAX_DESCRIPTION_LENGTH * 2).nullish(),
          isFeatured: z.boolean().optional(),
          imageKey: imageKey.optional(),
          variants: z
            .array(z.object({ id: uuid.optional(), name, price: vnd }))
            .min(1)
            .max(10)
            .optional(),
          optionGroupIds: z.array(uuid).max(20).optional(),
        })
        .strict(),
      r.body,
    );
    return r.idempotent(async (tx) => {
      await saveProduct(tx, r.ctx, r.actor, id, input);
      return { status: 200, body: { product: await getProduct(tx, mediaUrl, id) } };
    });
  },
);

export const productsArchive = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'món');
    const { archived } = parse(archivedBody, r.body);
    return r.idempotent(async (tx) => {
      await setProductArchived(tx, r.ctx, r.actor, id, archived);
      return { status: 200, body: { product: await getProduct(tx, mediaUrl, id) } };
    });
  },
);

export const productOptionGroupsSet = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'món');
    const input = parse(z.object({ optionGroupIds: z.array(uuid).max(20) }), r.body);
    return r.idempotent(async (tx) => {
      await setProductOptionGroups(tx, r.ctx, r.actor, id, input.optionGroupIds);
      return { status: 200, body: { product: await getProduct(tx, mediaUrl, id) } };
    });
  },
);

export const variantsCreate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const productId = idParam(r, 'món');
    const input = parse(z.object({ name, price: vnd }), r.body);
    return r.idempotent(async (tx) => ({
      status: 201,
      body: { variant: await addVariant(tx, r.ctx, r.actor, productId, input) },
    }));
  },
);

/** REQ-PRD-07: price changes are OWNER-only (catalog.manage) and audited. */
export const variantsUpdate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'size');
    const input = parse(
      z.object({ name: name.optional(), price: vnd.optional() }).strict(),
      r.body,
    );
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { variant: await updateVariant(tx, r.ctx, r.actor, id, input) },
    }));
  },
);

export const variantsArchive = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'size');
    const { archived } = parse(archivedBody, r.body);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { variant: await setVariantArchived(tx, r.ctx, r.actor, id, archived) },
    }));
  },
);

// ── Option groups and modifiers (O-05) ────────────────────────────────────────

const groupFields = {
  isRequired: z.boolean(),
  minSelect: z.number().int().min(0).max(50),
  maxSelect: z.number().int().min(0).max(50),
};

export const optionGroupsList = defineRoute(
  { auth: 'account', permission: 'menu.view' },
  async (r) => ({
    body: { optionGroups: await listOptionGroups(r.ctx.db, includeArchived(r)) },
  }),
);

export const optionGroupsCreate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const input = parse(z.object({ name, ...groupFields }), r.body);
    return r.idempotent(async (tx) => ({
      status: 201,
      body: { optionGroup: await createOptionGroup(tx, r.ctx, r.actor, input) },
    }));
  },
);

export const optionGroupsUpdate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'nhóm tùy chọn');
    const input = parse(
      z
        .object({
          name: name.optional(),
          isRequired: groupFields.isRequired.optional(),
          minSelect: groupFields.minSelect.optional(),
          maxSelect: groupFields.maxSelect.optional(),
        })
        .strict(),
      r.body,
    );
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { optionGroup: await updateOptionGroup(tx, r.ctx, r.actor, id, input) },
    }));
  },
);

export const optionGroupsArchive = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'nhóm tùy chọn');
    const { archived } = parse(archivedBody, r.body);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { optionGroup: await setOptionGroupArchived(tx, r.ctx, r.actor, id, archived) },
    }));
  },
);

export const modifiersCreate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const groupId = idParam(r, 'nhóm tùy chọn');
    const input = parse(z.object({ name, priceDelta: vnd }), r.body);
    return r.idempotent(async (tx) => ({
      status: 201,
      body: { modifier: await addModifier(tx, r.ctx, r.actor, groupId, input) },
    }));
  },
);

export const modifiersUpdate = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'tùy chọn');
    const input = parse(
      z.object({ name: name.optional(), priceDelta: vnd.optional() }).strict(),
      r.body,
    );
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { modifier: await updateModifier(tx, r.ctx, r.actor, id, input) },
    }));
  },
);

export const modifiersArchive = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const id = idParam(r, 'tùy chọn');
    const { archived } = parse(archivedBody, r.body);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { modifier: await setModifierArchived(tx, r.ctx, r.actor, id, archived) },
    }));
  },
);

// ── Availability (REQ-PRD-06): OWNER and STAFF ────────────────────────────────

export const availabilitySet = defineRoute(
  { auth: 'account', permission: 'availability.toggle' },
  async (r) => {
    const input = parse(
      z.object({
        kind: z.enum(['product', 'variant', 'modifier']),
        id: uuid,
        isAvailable: z.boolean(),
      }),
      r.body,
    );
    return r.idempotent(async (tx) => ({
      status: 200,
      body: await setAvailability(tx, r.ctx, r.actor, input.kind, input.id, input.isAvailable),
    }));
  },
);

// ── Photos (O-04) ─────────────────────────────────────────────────────────────

/**
 * Raw image body (image/jpeg, png, webp, heic). Normalised to WebP and stored in the public R2
 * bucket under a content hash, so retries are harmless. Returns the key to save on the product.
 */
export const imagesUpload = defineRoute(
  { auth: 'account', permission: 'catalog.manage', rawBody: true },
  async (r) => {
    const declared = Number(r.request.headers.get('content-length') ?? '0');
    if (declared > MAX_UPLOAD_BYTES)
      throw new AppError('PAYLOAD_TOO_LARGE', 'Ảnh quá lớn (tối đa 10 MB).');
    if (!r.request.headers.get('content-type')?.startsWith('image/')) {
      throw new AppError('UNSUPPORTED_MEDIA', 'Chỉ nhận ảnh JPG, PNG, WebP hoặc HEIC.');
    }
    const raw = new Uint8Array(await r.request.arrayBuffer());
    if (raw.byteLength > MAX_UPLOAD_BYTES)
      throw new AppError('PAYLOAD_TOO_LARGE', 'Ảnh quá lớn (tối đa 10 MB).');
    let processed;
    try {
      processed = await processMenuImage(raw);
    } catch (err) {
      if (err instanceof ImageRejected)
        throw new AppError('UNSUPPORTED_MEDIA', 'File không phải ảnh hợp lệ.');
      throw err;
    }
    const key = menuImageKey(processed.bytes);
    await mediaStore().put(key, processed.bytes, 'image/webp');
    return {
      status: 201,
      body: { key, url: mediaUrl(key), width: processed.width, height: processed.height },
    };
  },
);

/** Dev only: serves photos of the local media driver. Staging/production use the R2 public URL. */
export const mediaGet = defineRoute({ auth: 'none' }, async (r) => {
  const store = mediaStore();
  const key = r.params.key ?? '';
  const bytes =
    store.driver !== 'r2' && MENU_IMAGE_KEY_RE.test(key) ? await store.read?.(key) : null;
  if (!bytes) throw new AppError('NOT_FOUND', 'Không tìm thấy ảnh.');
  return { raw: bytes, contentType: 'image/webp' };
});

// ── Initial menu import (infra/initial-menu) ──────────────────────────────────

const importSchema = z.object({
  categories: z.array(z.object({ name })).min(1).max(100),
  products: z
    .array(
      z.object({
        category: name,
        name,
        description: text(MAX_DESCRIPTION_LENGTH * 2).nullish(),
        isFeatured: z.boolean().optional(),
        imageKey: imageKey.optional(),
        variants: z
          .array(z.object({ name: name.nullish(), price: vnd }))
          .min(1)
          .max(10),
      }),
    )
    .max(500),
  optionGroups: z
    .array(
      z.object({
        name,
        ...groupFields,
        modifiers: z.array(z.object({ name, priceDelta: vnd })).max(50),
      }),
    )
    .max(100),
  productOptionGroups: z
    .array(z.object({ product: name, optionGroups: z.array(name).max(20) }))
    .max(500),
});

/** One transaction; `?dryRun=1` runs every check then rolls back. */
export const catalogImport = defineRoute(
  { auth: 'account', permission: 'catalog.manage' },
  async (r) => {
    const data = parse(importSchema, r.body);
    if (new URL(r.request.url).searchParams.get('dryRun') === '1') {
      const DRY = Symbol('dry-run');
      let summary: unknown;
      try {
        await r.ctx.db.transaction(async (tx) => {
          summary = await importCatalog(tx, r.ctx, r.actor, data);
          throw DRY;
        });
      } catch (err) {
        if (err !== DRY) throw err;
      }
      return { body: { dryRun: true, summary } };
    }
    return r.idempotent(async (tx) => ({
      status: 201,
      body: { dryRun: false, summary: await importCatalog(tx, r.ctx, r.actor, data) },
    }));
  },
);
