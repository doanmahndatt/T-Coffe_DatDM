'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MoneyInput } from '@/components/catalog-ui';
import { Button, ErrorBox, Field, Loading, Notice } from '@/components/ui';
import { api, errorMessage, newKey } from '@/lib/api';
import { parseMoneyInput } from '@/lib/money';
import type { Category } from '@/lib/types';

interface SizeRow {
  name: string;
  price: string;
}

/** O-04 · Thêm món: at least one size with a price (REQ-PRD-03). Photo and options are set after saving. */
export default function NewProductPage() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [featured, setFeatured] = useState(false);
  const [hasSizes, setHasSizes] = useState(false);
  const [sizes, setSizes] = useState<SizeRow[]>([{ name: '', price: '' }]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(newKey());

  const load = () => {
    setLoadError(null);
    api<{ categories: Category[] }>('/api/catalog/categories')
      .then((r) => {
        setCategories(r.categories);
        setCategoryId((c) => c || r.categories[0]?.id || '');
      })
      .catch((e) => setLoadError(errorMessage(e)));
  };
  useEffect(load, []);

  if (loadError) return <ErrorBox message={loadError} onRetry={load} />;
  if (!categories) return <Loading />;
  if (categories.length === 0) {
    return (
      <div className="state state-empty">
        <p>Cần tạo danh mục trước.</p>
        <Link className="btn btn-secondary" href="/owner/menu/categories">
          Tạo danh mục
        </Link>
      </div>
    );
  }

  const rows = hasSizes ? sizes : sizes.slice(0, 1);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Nhập tên món.');
    const variants = [];
    for (const [i, s] of rows.entries()) {
      const price = parseMoneyInput(s.price);
      if (price === null)
        return setError(`Nhập giá${hasSizes ? ` cho size thứ ${i + 1}` : ''} (số nguyên đồng).`);
      if (hasSizes && !s.name.trim())
        return setError(`Nhập tên size thứ ${i + 1}, ví dụ M hoặc L.`);
      variants.push({ name: hasSizes ? s.name : null, price });
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ product: { id: string } }>('/api/catalog/products', {
        body: {
          categoryId,
          name,
          description: description || null,
          isFeatured: featured,
          variants,
        },
        idempotencyKey: key.current,
      });
      window.location.assign(`/owner/menu/products/${r.product.id}?created=1`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
      key.current = newKey();
    }
  };

  return (
    <section>
      <Link href="/owner/menu/products" className="back">
        ← Danh sách món
      </Link>
      <h1>Thêm món</h1>
      <form className="panel" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="cat">Danh mục</label>
          <select id="cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <Field label="Tên món" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <Field
          label="Mô tả ngắn (không bắt buộc)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={300}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={featured}
            onChange={(e) => setFeatured(e.target.checked)}
          />{' '}
          Hiện trong nhóm "Nên thử"
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={hasSizes}
            onChange={(e) => setHasSizes(e.target.checked)}
          />{' '}
          Món có nhiều size
        </label>

        <fieldset className="field">
          <legend>{hasSizes ? 'Size và giá' : 'Giá'}</legend>
          {rows.map((s, i) => (
            <div key={i} className="size-row">
              {hasSizes ? (
                <input
                  aria-label={`Tên size ${i + 1}`}
                  placeholder="M"
                  value={s.name}
                  onChange={(e) =>
                    setSizes((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
                  }
                />
              ) : null}
              <MoneyInput
                aria-label={hasSizes ? `Giá size ${i + 1}` : 'Giá'}
                placeholder="29.000"
                value={s.price}
                onChange={(v) =>
                  setSizes((l) => l.map((x, j) => (j === i ? { ...x, price: v } : x)))
                }
              />
              {hasSizes && rows.length > 1 ? (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Bỏ size ${i + 1}`}
                  onClick={() => setSizes((l) => l.filter((_, j) => j !== i))}
                >
                  ✕
                </button>
              ) : null}
            </div>
          ))}
          {hasSizes ? (
            <Button type="button" onClick={() => setSizes((l) => [...l, { name: '', price: '' }])}>
              + Thêm size
            </Button>
          ) : null}
        </fieldset>
        {error ? <Notice kind="error">{error}</Notice> : null}
        <Button type="submit" variant="primary" className="wide" busy={busy} writes>
          Lưu món
        </Button>
      </form>
    </section>
  );
}
