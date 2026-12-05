'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AvailabilitySwitch, useAction } from '@/components/catalog-ui';
import { Empty, ErrorBox, Loading, Notice } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatVnd } from '@/lib/money';
import type { Category, ProductSummary } from '@/lib/types';

type Status = 'all' | 'available' | 'out' | 'archived';

/**
 * O-03 · Món. Availability switches on the row — one tap, no sub-page (UIUX O-03). Archived
 * products are hidden unless the "Đã lưu trữ" filter is chosen.
 */
export default function ProductsPage() {
  const [products, setProducts] = useState<ProductSummary[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [q, setQ] = useState('');
  const toggle = useAction();

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [p, c] = await Promise.all([
        api<{ products: ProductSummary[] }>(
          `/api/catalog/products${status === 'archived' ? '?archived=1' : ''}`,
        ),
        api<{ categories: Category[] }>('/api/catalog/categories'),
      ]);
      setProducts(p.products);
      setCategories(c.categories);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [status]);
  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (products ?? []).filter(
      (p) =>
        (!category || p.categoryId === category) &&
        (status === 'archived' ? p.archivedAt : !p.archivedAt) &&
        (status !== 'available' || p.isAvailable) &&
        (status !== 'out' || !p.isAvailable || p.variants.every((v) => !v.isAvailable)) &&
        (!needle || p.name.toLowerCase().includes(needle)),
    );
  }, [products, category, status, q]);

  const setAvailable = async (kind: 'product' | 'variant', id: string, isAvailable: boolean) => {
    const prev = products;
    setProducts((list) =>
      (list ?? []).map((p) =>
        kind === 'product' && p.id === id
          ? { ...p, isAvailable }
          : {
              ...p,
              variants: p.variants.map((v) =>
                kind === 'variant' && v.id === id ? { ...v, isAvailable } : v,
              ),
            },
      ),
    );
    if (!(await toggle.run('/api/catalog/availability', { body: { kind, id, isAvailable } })))
      setProducts(prev);
  };

  return (
    <section>
      <div className="section-head">
        <h1>Món</h1>
        <Link className="btn btn-primary" href="/owner/menu/products/new">
          + Thêm món
        </Link>
      </div>
      <div className="filters panel">
        <label>
          Tìm món
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tên món"
          />
        </label>
        <label>
          Danh mục
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Tất cả</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Trạng thái
          <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            <option value="all">Đang bán</option>
            <option value="available">Còn hàng</option>
            <option value="out">Hết hàng</option>
            <option value="archived">Đã lưu trữ</option>
          </select>
        </label>
      </div>
      {toggle.error ? <Notice kind="error">{toggle.error}</Notice> : null}

      {loadError ? (
        <ErrorBox message={loadError} onRetry={() => void load()} />
      ) : !products ? (
        <Loading />
      ) : categories.length === 0 ? (
        <Empty
          action={
            <Link className="btn btn-secondary" href="/owner/menu/categories">
              Tạo danh mục
            </Link>
          }
        >
          Cần có danh mục trước khi thêm món.
        </Empty>
      ) : shown.length === 0 ? (
        <Empty>
          {products.length === 0
            ? 'Chưa có món nào. Bấm "+ Thêm món".'
            : 'Không có món nào khớp bộ lọc.'}
        </Empty>
      ) : (
        <ul className="list">
          {shown.map((p) => (
            <li key={p.id} className={`product-row ${p.archivedAt ? 'inactive' : ''}`}>
              <Link href={`/owner/menu/products/${p.id}`} className="product-main">
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- R2 public URL, already resized server-side
                  <img src={p.imageUrl} alt="" className="thumb" loading="lazy" />
                ) : (
                  <span className="thumb thumb-empty" aria-hidden>
                    ☕
                  </span>
                )}
                <span>
                  <strong>{p.name}</strong>
                  {p.isFeatured ? <span className="badge badge-warn">Nên thử</span> : null}
                  {p.archivedAt ? <span className="badge badge-off">Đã lưu trữ</span> : null}
                  <span className="muted small">
                    {p.categoryName} ·{' '}
                    {p.variants
                      .map(
                        (v) => `${v.name === 'Mặc định' ? '' : `${v.name} `}${formatVnd(v.price)}`,
                      )
                      .join(' · ')}
                  </span>
                </span>
              </Link>
              {!p.archivedAt ? (
                <div className="availability">
                  <AvailabilitySwitch
                    label={p.name}
                    checked={p.isAvailable}
                    onChange={(v) => void setAvailable('product', p.id, v)}
                  />
                  {p.variants.length > 1 && p.isAvailable ? (
                    <div className="size-switches">
                      {p.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          className={`size-chip ${v.isAvailable ? 'on' : 'off'}`}
                          aria-pressed={v.isAvailable}
                          aria-label={`Size ${v.name}: ${v.isAvailable ? 'còn hàng' : 'hết hàng'}`}
                          onClick={() => void setAvailable('variant', v.id, !v.isAvailable)}
                        >
                          {v.isAvailable ? '✓' : '✕'} {v.name}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
