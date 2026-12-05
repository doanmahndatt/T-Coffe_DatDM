'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Empty, ErrorBox, Loading } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatVnd } from '@/lib/money';
import type { OptionGroup, ProductSummary } from '@/lib/types';

/**
 * S-18 · Thực đơn (xem) for STAFF: prices and what is out of stock, nothing editable.
 * REQ-PRD-06 after Review 6.12: the owner works the bar and is the one who knows the stock, so
 * only OWNER toggles availability (on O-03). The waiter needs the same list to answer guests.
 */
export default function StaffMenuPage() {
  const [products, setProducts] = useState<ProductSummary[] | null>(null);
  const [groups, setGroups] = useState<OptionGroup[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [onlyOut, setOnlyOut] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [p, g] = await Promise.all([
        api<{ products: ProductSummary[] }>('/api/catalog/products'),
        api<{ optionGroups: OptionGroup[] }>('/api/catalog/option-groups'),
      ]);
      setProducts(p.products.filter((x) => !x.archivedAt));
      setGroups(g.optionGroups.filter((x) => !x.archivedAt));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const needle = q.trim().toLowerCase();
  const byCategory = useMemo(() => {
    const out = new Map<string, ProductSummary[]>();
    for (const p of products ?? []) {
      const variants = p.variants.filter((v) => !v.archivedAt);
      const isOut = !p.isAvailable || variants.every((v) => !v.isAvailable);
      if (needle && !p.name.toLowerCase().includes(needle)) continue;
      if (onlyOut && !isOut) continue;
      out.set(p.categoryName, [...(out.get(p.categoryName) ?? []), { ...p, variants }]);
    }
    return [...out.entries()];
  }, [products, needle, onlyOut]);

  const shownGroups = useMemo(
    () =>
      groups
        .map((g) => ({
          ...g,
          modifiers: g.modifiers.filter(
            (m) =>
              !m.archivedAt &&
              (!needle ||
                m.name.toLowerCase().includes(needle) ||
                g.name.toLowerCase().includes(needle)) &&
              (!onlyOut || !m.isAvailable),
          ),
        }))
        .filter((g) => g.modifiers.length > 0),
    [groups, needle, onlyOut],
  );

  return (
    <section>
      <h1>Thực đơn</h1>
      <p className="muted small">
        Giá và tình trạng món để trả lời khách. Món hết hàng do chủ quán bật tắt ở quầy bar.
      </p>
      <div className="filters panel">
        <label>
          Tìm
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tên món hoặc topping"
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={onlyOut} onChange={(e) => setOnlyOut(e.target.checked)} />{' '}
          Chỉ hiện thứ đang hết
        </label>
      </div>

      {loadError ? (
        <ErrorBox message={loadError} onRetry={() => void load()} />
      ) : !products ? (
        <Loading />
      ) : byCategory.length === 0 && shownGroups.length === 0 ? (
        <Empty>
          {products.length === 0
            ? 'Thực đơn chưa có món nào.'
            : onlyOut
              ? 'Không có gì đang hết hàng.'
              : 'Không tìm thấy.'}
        </Empty>
      ) : (
        <>
          {byCategory.map(([category, list]) => (
            <div key={category} className="panel">
              <h2>{category}</h2>
              <ul className="list">
                {list.map((p) => (
                  <li key={p.id} className="product-row">
                    <div className="product-main">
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
                        <span className="muted small">
                          {p.variants
                            .map(
                              (v) =>
                                `${v.name === 'Mặc định' ? '' : `${v.name} `}${formatVnd(v.price)}${
                                  p.isAvailable && !v.isAvailable ? ' (hết)' : ''
                                }`,
                            )
                            .join(' · ')}
                        </span>
                      </span>
                    </div>
                    <span className={`badge ${p.isAvailable ? 'badge-ok' : 'badge-out'}`}>
                      {p.isAvailable ? 'Còn hàng' : 'Hết hàng'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {shownGroups.map((g) => (
            <div key={g.id} className="panel">
              <h2>{g.name}</h2>
              <ul className="list">
                {g.modifiers.map((m) => (
                  <li key={m.id} className="list-item static menu-read-row">
                    <div className="grow">
                      <strong>{m.name}</strong>
                      {m.priceDelta > 0 ? (
                        <span className="muted small">+{formatVnd(m.priceDelta)}</span>
                      ) : null}
                    </div>
                    <span className={`badge ${m.isAvailable ? 'badge-ok' : 'badge-out'}`}>
                      {m.isAvailable ? 'Còn hàng' : 'Hết hàng'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
