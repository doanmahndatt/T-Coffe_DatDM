import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { schema } from '@tcoffee/db';
import { configureApi, handlers as h, resetLimiters, type RouteHandler } from '../src/api';
import { MemoryStore, setMediaStore } from '../src/infra/media';
import { Browser, ownerBrowser, readyStaff } from './browser';
import { resetDb, testDb } from './db';

const clock = new Date('2026-12-02T03:00:00Z');
let media: MemoryStore;

beforeAll(async () => {
  const { db } = await testDb();
  configureApi({ db: () => db, now: () => clock });
});
beforeEach(async () => {
  resetLimiters();
  media = new MemoryStore();
  setMediaStore(media);
  await resetDb();
});

type Menu = {
  categories: {
    id: string;
    name: string;
    products: {
      id: string;
      name: string;
      isAvailable: boolean;
      imageUrl: string | null;
      variants: { id: string; name: string; price: number; isAvailable: boolean }[];
      optionGroups: {
        id: string;
        name: string;
        modifiers: { id: string; name: string; priceDelta: number }[];
      }[];
    }[];
  }[];
  featuredProductIds: string[];
};

async function auditActions(entityId: string) {
  const { db } = await testDb();
  return (
    await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.entityId, entityId))
  ).map((r) => r.action);
}

/** Small fake menu built through the API like O-02…O-05 would. */
async function seedMenu(b: Browser) {
  const cafe = (await b.call(h.categoriesCreate, { body: { name: 'Cà phê' } })).json.category;
  const tea = (await b.call(h.categoriesCreate, { body: { name: 'Trà' } })).json.category;
  const sua = (
    await b.call(h.productsCreate, {
      body: {
        categoryId: cafe.id,
        name: 'Cà phê sữa',
        isFeatured: true,
        variants: [
          { name: 'M', price: 29000 },
          { name: 'L', price: 35000 },
        ],
      },
    })
  ).json.product;
  const den = (
    await b.call(h.productsCreate, {
      body: { categoryId: cafe.id, name: 'Cà phê đen', variants: [{ price: 25000 }] },
    })
  ).json.product;
  const sugar = (
    await b.call(h.optionGroupsCreate, {
      body: { name: 'Mức đường', isRequired: true, minSelect: 1, maxSelect: 1 },
    })
  ).json.optionGroup;
  const topping = (
    await b.call(h.optionGroupsCreate, {
      body: { name: 'Topping', isRequired: false, minSelect: 0, maxSelect: 3 },
    })
  ).json.optionGroup;
  for (const n of ['Bình thường', 'Ít đường']) {
    await b.call(h.modifiersCreate, { body: { name: n, priceDelta: 0 }, params: { id: sugar.id } });
  }
  const pearl = (
    await b.call(h.modifiersCreate, {
      body: { name: 'Trân châu', priceDelta: 8000 },
      params: { id: topping.id },
    })
  ).json.modifier;
  for (const p of [sua, den]) {
    await b.call(h.productOptionGroupsSet, {
      method: 'PUT',
      body: { optionGroupIds: [sugar.id, topping.id] },
      params: { id: p.id },
    });
  }
  return { cafe, tea, sua, den, sugar, topping, pearl };
}

const getMenu = async () => (await new Browser('198.51.100.1').call(h.menu)).json as Menu;

describe('catalog CRUD (REQ-PRD-01…05)', () => {
  it('builds a menu; product without sizes gets one default size; menu follows display order', async () => {
    const { b } = await ownerBrowser();
    const m = await seedMenu(b);
    const menu = await getMenu();
    // "Trà" has no products yet → not on the guest menu.
    expect(menu.categories.map((c) => c.name)).toEqual(['Cà phê']);
    const [sua, den] = menu.categories[0]!.products;
    expect(sua!.variants.map((v) => [v.name, v.price])).toEqual([
      ['M', 29000],
      ['L', 35000],
    ]);
    expect(den!.variants.map((v) => v.name)).toEqual(['Mặc định']);
    expect(sua!.optionGroups.map((g) => g.name)).toEqual(['Mức đường', 'Topping']);
    expect(menu.featuredProductIds).toEqual([m.sua.id]);

    // Reorder categories (REQ-PRD-01, 09).
    await b.call(h.productsCreate, {
      body: { categoryId: m.tea.id, name: 'Trà đào', variants: [{ price: 39000 }] },
    });
    await b.call(h.catalogReorder, { body: { kind: 'category', ids: [m.tea.id, m.cafe.id] } });
    expect((await getMenu()).categories.map((c) => c.name)).toEqual(['Trà', 'Cà phê']);
  });

  it('a product needs at least one size; prices must be integer VND (INV-01)', async () => {
    const { b } = await ownerBrowser();
    const { cafe, sua } = await seedMenu(b);
    expect(
      (await b.call(h.productsCreate, { body: { categoryId: cafe.id, name: 'X', variants: [] } }))
        .status,
    ).toBe(400);
    for (const price of [29000.5, -1, '29000']) {
      const r = await b.call(h.productsCreate, {
        body: { categoryId: cafe.id, name: 'Y', variants: [{ price }] },
      });
      expect(r.status).toBe(400);
    }
    const sizes = (await b.call(h.productsGet, { params: { id: sua.id } })).json.product.variants;
    expect(
      (
        await b.call(h.variantsUpdate, {
          method: 'PATCH',
          body: { price: 29000.5 },
          params: { id: sizes[0].id },
        })
      ).status,
    ).toBe(400);
    // Last active size cannot be archived.
    await b.call(h.variantsArchive, { body: { archived: true }, params: { id: sizes[0].id } });
    const last = await b.call(h.variantsArchive, {
      body: { archived: true },
      params: { id: sizes[1].id },
    });
    expect(last.status).toBe(409);
  });

  it('names are unique among active items', async () => {
    const { b } = await ownerBrowser();
    await seedMenu(b);
    expect((await b.call(h.categoriesCreate, { body: { name: ' cà  PHÊ ' } })).status).toBe(409);
  });

  it('option group rules: min ≤ max, required ⇔ min ≥ 1; warnings when max > options', async () => {
    const { b } = await ownerBrowser();
    for (const body of [
      { name: 'A', isRequired: true, minSelect: 0, maxSelect: 1 },
      { name: 'B', isRequired: false, minSelect: 2, maxSelect: 1 },
      { name: 'C', isRequired: false, minSelect: 0, maxSelect: 0 },
    ]) {
      expect((await b.call(h.optionGroupsCreate, { body })).status).toBe(400);
    }
    await seedMenu(b);
    const groups = (await b.call(h.optionGroupsList)).json.optionGroups;
    const topping = groups.find((g: { name: string }) => g.name === 'Topping');
    expect(topping.productCount).toBe(2);
    expect(topping.warnings[0]).toMatch(/Tối đa 3/);
  });

  it('a shared group: editing one modifier price changes every product using it (REQ-PRD-04)', async () => {
    const { b } = await ownerBrowser();
    const { pearl } = await seedMenu(b);
    await b.call(h.modifiersUpdate, {
      method: 'PATCH',
      body: { priceDelta: 10000 },
      params: { id: pearl.id },
    });
    const menu = await getMenu();
    for (const p of menu.categories[0]!.products) {
      const t = p.optionGroups.find((g) => g.name === 'Topping')!;
      expect(t.modifiers[0]!.priceDelta).toBe(10000);
    }
    expect(await auditActions(pearl.id)).toContain('MODIFIER_PRICE_CHANGE');
  });

  it('an archived modifier leaves the menu but stays on O-05 (last) so it can be restored', async () => {
    const { b } = await ownerBrowser();
    const { pearl, topping } = await seedMenu(b);
    await b.call(h.modifiersArchive, { body: { archived: true }, params: { id: pearl.id } });
    const groups = (await b.call(h.optionGroupsList)).json.optionGroups;
    const t = groups.find((g: { id: string }) => g.id === topping.id);
    expect(t.modifiers).toHaveLength(1);
    expect(t.modifiers[0].archivedAt).not.toBeNull();
    expect(t.warnings).toContain('Nhóm chưa có tùy chọn nào.');
    const menu = await getMenu();
    expect(
      menu.categories[0]!.products[0]!.optionGroups.find((g) => g.name === 'Topping'),
    ).toBeUndefined();
  });

  it('archive hides from the menu, keeps the row (REQ-PRD-08, INV-04); category with products cannot be archived', async () => {
    const { b } = await ownerBrowser();
    const { cafe, sua, topping } = await seedMenu(b);
    expect(
      (await b.call(h.categoriesArchive, { body: { archived: true }, params: { id: cafe.id } }))
        .status,
    ).toBe(409);
    expect(
      (
        await b.call(h.optionGroupsArchive, {
          body: { archived: true },
          params: { id: topping.id },
        })
      ).status,
    ).toBe(409);
    await b.call(h.productsArchive, { body: { archived: true }, params: { id: sua.id } });
    const names = (await getMenu()).categories.flatMap((c) => c.products.map((p) => p.name));
    expect(names).toEqual(['Cà phê đen']);
    const { db } = await testDb();
    const [row] = await db.select().from(schema.products).where(eq(schema.products.id, sua.id));
    expect(row!.archivedAt).not.toBeNull();
    // Archived products are hidden on O-03 by default and visible with the filter.
    expect((await b.call(h.productsList)).json.products).toHaveLength(1);
    expect((await b.call(h.productsList, { query: '?archived=1' })).json.products).toHaveLength(2);
    // Restore works.
    await b.call(h.productsArchive, { body: { archived: false }, params: { id: sua.id } });
    expect((await getMenu()).categories[0]!.products).toHaveLength(2);
  });
});

describe('availability per size (REQ-PRD-06)', () => {
  it('OWNER turns size L off: M still sellable; product and modifier toggles', async () => {
    const { b } = await ownerBrowser();
    const { sua, pearl } = await seedMenu(b);
    const sizes = (await b.call(h.productsList)).json.products.find(
      (p: { id: string }) => p.id === sua.id,
    ).variants;
    const L = sizes.find((v: { name: string }) => v.name === 'L');
    expect(
      (
        await b.call(h.availabilitySet, {
          body: { kind: 'variant', id: L.id, isAvailable: false },
        })
      ).status,
    ).toBe(200);
    const menuSizes = (await getMenu()).categories[0]!.products[0]!.variants;
    expect(menuSizes.map((v) => [v.name, v.isAvailable])).toEqual([
      ['M', true],
      ['L', false],
    ]);
    expect(
      (
        await b.call(h.availabilitySet, {
          body: { kind: 'modifier', id: pearl.id, isAvailable: false },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await b.call(h.availabilitySet, {
          body: { kind: 'product', id: sua.id, isAvailable: false },
        })
      ).status,
    ).toBe(200);
    expect((await getMenu()).categories[0]!.products[0]!.isAvailable).toBe(false);
    // Sizes created with the product are in its PRODUCT_CREATE row; the toggle has its own row.
    expect(await auditActions(L.id)).toEqual(['AVAILABILITY_CHANGE']);
  });

  it('STAFF reads the menu but cannot toggle; GUEST cannot either (Review 6.12)', async () => {
    const { b } = await ownerBrowser();
    const { sua } = await seedMenu(b);
    const staff = await readyStaff(b);
    // S-18: the same product and option-group lists, read-only.
    const list = await staff.b.call(h.productsList);
    expect(list.status).toBe(200);
    expect(list.json.products.map((p: { name: string }) => p.name)).toContain('Cà phê sữa');
    expect((await staff.b.call(h.optionGroupsList)).status).toBe(200);

    const denied = await staff.b.call(h.availabilitySet, {
      body: { kind: 'product', id: sua.id, isAvailable: false },
    });
    expect(denied.status).toBe(403);
    expect((await getMenu()).categories[0]!.products[0]!.isAvailable).toBe(true);

    const guest = await new Browser('198.51.100.9').call(h.availabilitySet, {
      body: { kind: 'product', id: sua.id, isAvailable: false },
    });
    expect(guest.status).toBe(401);
  });
});

describe('RBAC: only OWNER edits the catalog and prices (REQ-PRD-07)', () => {
  const ownerOnly: [
    string,
    RouteHandler,
    (m: Awaited<ReturnType<typeof seedMenu>>) => {
      method?: string;
      body?: unknown;
      params?: Record<string, string>;
    },
  ][] = [
    ['GET categories', h.categoriesList, () => ({})],
    ['POST categories', h.categoriesCreate, () => ({ body: { name: 'Bánh' } })],
    [
      'PATCH category',
      h.categoriesUpdate,
      (m) => ({ method: 'PATCH', body: { name: 'X' }, params: { id: m.cafe.id } }),
    ],
    [
      'archive category',
      h.categoriesArchive,
      (m) => ({ body: { archived: true }, params: { id: m.tea.id } }),
    ],
    [
      'reorder',
      h.catalogReorder,
      (m) => ({ body: { kind: 'category', ids: [m.tea.id, m.cafe.id] } }),
    ],
    ['GET product', h.productsGet, (m) => ({ params: { id: m.sua.id } })],
    [
      'POST product',
      h.productsCreate,
      (m) => ({ body: { categoryId: m.cafe.id, name: 'Z', variants: [{ price: 1000 }] } }),
    ],
    [
      'PATCH product',
      h.productsUpdate,
      (m) => ({ method: 'PATCH', body: { name: 'Z' }, params: { id: m.sua.id } }),
    ],
    [
      'archive product',
      h.productsArchive,
      (m) => ({ body: { archived: true }, params: { id: m.sua.id } }),
    ],
    [
      'set option groups',
      h.productOptionGroupsSet,
      (m) => ({ method: 'PUT', body: { optionGroupIds: [] }, params: { id: m.sua.id } }),
    ],
    [
      'POST size',
      h.variantsCreate,
      (m) => ({ body: { name: 'XL', price: 40000 }, params: { id: m.sua.id } }),
    ],
    [
      'PATCH size price',
      h.variantsUpdate,
      (m) => ({ method: 'PATCH', body: { price: 1 }, params: { id: m.sua.id } }),
    ],
    [
      'archive size',
      h.variantsArchive,
      (m) => ({ body: { archived: true }, params: { id: m.sua.id } }),
    ],
    [
      'POST group',
      h.optionGroupsCreate,
      () => ({ body: { name: 'G', isRequired: false, minSelect: 0, maxSelect: 1 } }),
    ],
    [
      'PATCH group',
      h.optionGroupsUpdate,
      (m) => ({ method: 'PATCH', body: { maxSelect: 2 }, params: { id: m.topping.id } }),
    ],
    [
      'archive group',
      h.optionGroupsArchive,
      (m) => ({ body: { archived: true }, params: { id: m.topping.id } }),
    ],
    [
      'POST modifier',
      h.modifiersCreate,
      (m) => ({ body: { name: 'Kem', priceDelta: 1 }, params: { id: m.topping.id } }),
    ],
    [
      'PATCH modifier price',
      h.modifiersUpdate,
      (m) => ({ method: 'PATCH', body: { priceDelta: 1 }, params: { id: m.pearl.id } }),
    ],
    [
      'archive modifier',
      h.modifiersArchive,
      (m) => ({ body: { archived: true }, params: { id: m.pearl.id } }),
    ],
    [
      'PUT product (single save)',
      h.productsSave,
      (m) => ({ method: 'PUT', body: { name: 'Z' }, params: { id: m.sua.id } }),
    ],
    [
      'toggle availability',
      h.availabilitySet,
      (m) => ({
        body: { kind: 'product', id: m.sua.id, isAvailable: false },
      }),
    ],
    ['upload image', h.imagesUpload, () => ({ body: {} })],
    ['import', h.catalogImport, () => ({ body: {} })],
  ];

  it.each(ownerOnly)('STAFF → 403 on %s', async (_n, handler, opts) => {
    const { b } = await ownerBrowser();
    const m = await seedMenu(b);
    const staff = await readyStaff(b);
    const r = await staff.b.call(handler, opts(m));
    expect(r.status).toBe(403);
  });

  it('a price change is audited with before and after', async () => {
    const { b } = await ownerBrowser();
    const { sua } = await seedMenu(b);
    const sizes = (await b.call(h.productsGet, { params: { id: sua.id } })).json.product.variants;
    await b.call(h.variantsUpdate, {
      method: 'PATCH',
      body: { price: 31000 },
      params: { id: sizes[0].id },
    });
    const logs = (await b.call(h.auditList, { query: '?action=VARIANT_PRICE_CHANGE' })).json.items;
    expect(logs[0]).toMatchObject({ before: { price: 29000 }, after: { price: 31000 } });
  });
});

describe('single save on the product screen (O-04, Review 6.12)', () => {
  it('one request saves info, sizes and option groups together; the dropped size is archived', async () => {
    const { b } = await ownerBrowser();
    const { sua, tea, sugar } = await seedMenu(b);
    const before = (await b.call(h.productsGet, { params: { id: sua.id } })).json.product;
    const [M, L] = before.variants as { id: string; name: string; price: number }[];

    const r = await b.call(h.productsSave, {
      method: 'PUT',
      params: { id: sua.id },
      body: {
        categoryId: tea.id,
        name: 'Cà phê sữa đá',
        description: 'Đậm vị',
        isFeatured: false,
        // L is renamed and repriced, M is dropped, XL is new, and the order is L then XL.
        variants: [
          { id: L!.id, name: 'Lớn', price: 37000 },
          { name: 'XL', price: 42000 },
        ],
        optionGroupIds: [sugar.id],
      },
    });
    expect(r.status).toBe(200);
    const after = r.json.product;
    expect(after.name).toBe('Cà phê sữa đá');
    expect(after.categoryId).toBe(tea.id);
    expect(after.description).toBe('Đậm vị');
    expect(after.isFeatured).toBe(false);
    expect(after.optionGroups.map((g: { id: string }) => g.id)).toEqual([sugar.id]);
    expect(
      after.variants
        .filter((v: { archivedAt: string | null }) => !v.archivedAt)
        .map((v: { name: string; price: number }) => [v.name, v.price]),
    ).toEqual([
      ['Lớn', 37000],
      ['XL', 42000],
    ]);
    // INV-03/04: the dropped size is archived, still there, and old orders keep their snapshot.
    const droppedRow = after.variants.find((v: { id: string }) => v.id === M!.id);
    expect(droppedRow.archivedAt).not.toBeNull();
    expect(await auditActions(M!.id)).toEqual(['VARIANT_ARCHIVE']);
    // REQ-PRD-07: the price change is still findable on its own action.
    expect(await auditActions(L!.id)).toEqual(['VARIANT_PRICE_CHANGE']);
    expect(await auditActions(sua.id)).toEqual([
      'PRODUCT_CREATE',
      'PRODUCT_OPTION_GROUPS_SET',
      'PRODUCT_UPDATE',
      'PRODUCT_OPTION_GROUPS_SET',
    ]);
  });

  it('nothing is saved when one part of the save fails', async () => {
    const { b } = await ownerBrowser();
    const { sua } = await seedMenu(b);
    const before = (await b.call(h.productsGet, { params: { id: sua.id } })).json.product;
    const [M] = before.variants as { id: string }[];

    const r = await b.call(h.productsSave, {
      method: 'PUT',
      params: { id: sua.id },
      body: {
        name: 'Tên mới',
        variants: [{ id: M!.id, name: 'M', price: 31000 }],
        // Not a real group: the whole transaction must roll back.
        optionGroupIds: ['00000000-0000-4000-8000-000000000000'],
      },
    });
    expect(r.status).toBe(400);
    const now = (await b.call(h.productsGet, { params: { id: sua.id } })).json.product;
    expect(now.name).toBe('Cà phê sữa');
    expect(now.variants.map((v: { name: string; price: number }) => [v.name, v.price])).toEqual([
      ['M', 29000],
      ['L', 35000],
    ]);
  });

  it('a size the owner left untouched gets no audit row; an unknown size is refused', async () => {
    const { b } = await ownerBrowser();
    const { sua } = await seedMenu(b);
    const before = (await b.call(h.productsGet, { params: { id: sua.id } })).json.product;
    const [M, L] = before.variants as { id: string; name: string; price: number }[];
    await b.call(h.productsSave, {
      method: 'PUT',
      params: { id: sua.id },
      body: {
        variants: [
          { id: M!.id, name: M!.name, price: M!.price },
          { id: L!.id, name: L!.name, price: L!.price },
        ],
      },
    });
    expect(await auditActions(M!.id)).toEqual([]);
    const bad = await b.call(h.productsSave, {
      method: 'PUT',
      params: { id: sua.id },
      body: { variants: [{ id: '00000000-0000-4000-8000-000000000000', name: 'M', price: 1000 }] },
    });
    expect(bad.status).toBe(400);
  });
});

describe('photos (REQ-PRD-02, REQ-NFR-41)', () => {
  async function photo(width: number, height: number) {
    return sharp({ create: { width, height, channels: 3, background: '#7a4a2a' } })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Copyright: 'GPS test' } } })
      .toBuffer();
  }
  async function upload(b: Browser, bytes: Uint8Array<ArrayBuffer>, contentType = 'image/jpeg') {
    const res = await h.imagesUpload(
      new Request('http://localhost/api/catalog/images', {
        method: 'POST',
        headers: {
          cookie: `tc_session=${b.cookies.get('tc_session')}`,
          'content-type': contentType,
        },
        body: bytes,
      }),
    );
    return {
      status: res.status,
      json: (await res.json()) as { key: string; width: number; height: number },
    };
  }

  it('resizes to ≤ 1024 px WebP, strips metadata, same photo → same key; product shows the URL', async () => {
    const { b } = await ownerBrowser();
    const { sua } = await seedMenu(b);
    const big = await photo(3000, 2000);
    const r1 = await upload(b, big);
    expect(r1.status).toBe(201);
    expect(r1.json).toMatchObject({ width: 1024, height: 683 });
    expect(r1.json.key).toMatch(/^menu\/[0-9a-f]{32}\.webp$/);
    const stored = media.objects.get(r1.json.key)!;
    expect(stored.contentType).toBe('image/webp');
    expect((await sharp(stored.bytes).metadata()).exif).toBeUndefined();
    expect((await upload(b, big)).json.key).toBe(r1.json.key);

    await b.call(h.productsUpdate, {
      method: 'PATCH',
      body: { imageKey: r1.json.key },
      params: { id: sua.id },
    });
    expect((await getMenu()).categories[0]!.products[0]!.imageUrl).toBe(
      `https://media.test/${r1.json.key}`,
    );
    // Arbitrary keys are refused (the DB only stores keys we produced).
    expect(
      (
        await b.call(h.productsUpdate, {
          method: 'PATCH',
          body: { imageKey: '../etc/passwd' },
          params: { id: sua.id },
        })
      ).status,
    ).toBe(400);
  });

  it('rejects non-images and wrong content types', async () => {
    const { b } = await ownerBrowser();
    expect((await upload(b, new TextEncoder().encode('not an image'))).status).toBe(415);
    expect((await upload(b, await photo(10, 10), 'application/pdf')).status).toBe(415);
  });
});

describe('initial menu import (infra/initial-menu)', () => {
  const data = {
    categories: [{ name: 'Cà phê' }, { name: 'Trà' }],
    products: [
      {
        category: 'Cà phê',
        name: 'Cà phê sữa',
        isFeatured: true,
        variants: [
          { name: 'M', price: 29000 },
          { name: 'L', price: 35000 },
        ],
      },
      { category: 'Trà', name: 'Trà đào', variants: [{ price: 39000 }] },
    ],
    optionGroups: [
      {
        name: 'Mức đường',
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        modifiers: [
          { name: 'Bình thường', priceDelta: 0 },
          { name: 'Ít', priceDelta: 0 },
        ],
      },
    ],
    productOptionGroups: [
      { product: 'Cà phê sữa', optionGroups: ['Mức đường'] },
      { product: 'Trà đào', optionGroups: ['Mức đường'] },
    ],
  };

  it('dry run checks without saving; real run saves everything in one go; second run refused', async () => {
    const { b } = await ownerBrowser();
    const dry = await b.call(h.catalogImport, { body: data, query: '?dryRun=1' });
    expect(dry.json).toMatchObject({
      dryRun: true,
      summary: { categories: 2, products: 2, variants: 3, optionGroups: 1, modifiers: 2 },
    });
    expect((await getMenu()).categories).toEqual([]);

    expect((await b.call(h.catalogImport, { body: data })).status).toBe(201);
    const menu = await getMenu();
    expect(menu.categories.map((c) => c.name)).toEqual(['Cà phê', 'Trà']);
    expect(menu.categories[1]!.products[0]!.optionGroups[0]!.modifiers).toHaveLength(2);
    const logs = (await b.call(h.auditList, { query: '?action=CATALOG_IMPORT' })).json.items;
    expect(logs).toHaveLength(1);

    expect((await b.call(h.catalogImport, { body: data })).status).toBe(409);
  });

  it('one bad row → nothing saved, the message names the item', async () => {
    const { b } = await ownerBrowser();
    const bad = {
      ...data,
      productOptionGroups: [{ product: 'Trà đào', optionGroups: ['Không có'] }],
    };
    const r = await b.call(h.catalogImport, { body: bad });
    expect(r.status).toBe(400);
    expect(r.json.error.message).toMatch(/Không có/);
    expect((await getMenu()).categories).toEqual([]);
    const dup = { ...data, products: [data.products[0], data.products[0]] };
    expect((await b.call(h.catalogImport, { body: dup })).json.error.message).toMatch(/Cà phê sữa/);
  });

  it('the sample menu in infra/initial-menu/mau, read by scripts/import-menu.mjs, is accepted', async () => {
    const script = new URL('../../../scripts/import-menu.mjs', import.meta.url).href;
    const mod = (await import(/* @vite-ignore */ script)) as {
      buildPayload: (
        dir: string,
        pics: string,
      ) => { payload: { products: { image: string | null }[] }; problems: string[] };
    };
    const dir = fileURLToPath(new URL('../../../infra/initial-menu/mau', import.meta.url));
    const { payload, problems } = mod.buildPayload(dir, dir);
    // The sample names photos that are not shipped (public repo): only those may be reported.
    expect(problems.every((m) => m.includes('ảnh'))).toBe(true);
    const body = { ...payload, products: payload.products.map(({ image: _image, ...x }) => x) };
    const { b } = await ownerBrowser();
    const r = await b.call(h.catalogImport, { body });
    expect(r.status).toBe(201);
    const menu = await getMenu();
    const sua = menu.categories[0]!.products.find((x) => x.name === 'Cà phê sữa')!;
    expect(sua.variants.map((v) => [v.name, v.price])).toEqual([
      ['M', 29000],
      ['L', 35000],
    ]);
    expect(sua.optionGroups.map((g) => g.name)).toEqual(['Mức đường', 'Mức đá']);
  });
});
