'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { MoneyInput, moved, uploadImage, useAction } from '@/components/catalog-ui';
import { Button, Confirm, ErrorBox, Field, Loading, Notice } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatVnd, groupDigits, parseMoneyInput } from '@/lib/money';
import type { Category, OptionGroup, ProductDetail } from '@/lib/types';

/**
 * O-04 · Chi tiết món. Everything on the screen — info, photo, sizes, option groups — is edited
 * locally and saved by the one "Lưu" button at the bottom, next to "Lưu trữ" (Review 6.12: the
 * owner reported that saving the info card silently dropped the other cards' edits). The save is
 * one PUT in one transaction, and a price change still asks for confirmation because old orders
 * keep the price they were sold at (INV-02).
 *
 * Stock (còn hàng / hết hàng) is not edited here: it is a one-tap switch on the product list
 * (O-03), the screen the owner keeps open at the bar.
 */

/** Server limit of PUT /api/catalog/products/:id; kept here so the button stops before a 400. */
const MAX_SIZES = 10;

interface Row {
  /** Stable key for React; equals the variant id for sizes that already exist. */
  key: string;
  id?: string;
  name: string;
  /** Grouped digits as typed ("35.000"); parsed to integer VND on save (INV-01). */
  price: string;
}

interface Draft {
  name: string;
  description: string;
  categoryId: string;
  isFeatured: boolean;
  imageKey: string | null;
  imageUrl: string | null;
  rows: Row[];
  /** Existing sizes taken out of the list: archived when the owner saves (INV-04). */
  dropped: string[];
  groupIds: string[];
}

function toDraft(p: ProductDetail): Draft {
  return {
    name: p.name,
    description: p.description ?? '',
    categoryId: p.categoryId,
    isFeatured: p.isFeatured,
    imageKey: p.imageKey,
    imageUrl: p.imageUrl,
    rows: p.variants
      .filter((v) => !v.archivedAt)
      .map((v) => ({ key: v.id, id: v.id, name: v.name, price: groupDigits(String(v.price)) })),
    dropped: [],
    groupIds: p.optionGroups.filter((g) => !g.archivedAt).map((g) => g.id),
  };
}

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [groups, setGroups] = useState<OptionGroup[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const save = useAction();
  const archive = useAction();
  const newRow = useRef(0);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [p, c, g] = await Promise.all([
        api<{ product: ProductDetail }>(`/api/catalog/products/${id}`),
        api<{ categories: Category[] }>('/api/catalog/categories'),
        api<{ optionGroups: OptionGroup[] }>('/api/catalog/option-groups'),
      ]);
      setProduct(p.product);
      setDraft(toDraft(p.product));
      setCategories(c.categories);
      setGroups(g.optionGroups.filter((x) => !x.archivedAt));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [id]);
  useEffect(() => {
    void load();
    if (new URLSearchParams(window.location.search).get('created'))
      setMsg({ kind: 'success', text: 'Đã tạo món. Thêm ảnh và tùy chọn bên dưới rồi bấm Lưu.' });
  }, [load]);

  const dirty = useMemo(
    () => (product && draft ? JSON.stringify(draft) !== JSON.stringify(toDraft(product)) : false),
    [product, draft],
  );
  // UIUX §1.5: never lose typed work silently.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (loadError) return <ErrorBox message={loadError} onRetry={() => void load()} />;
  if (!product || !draft) return <Loading />;

  const patch = (next: Partial<Draft>) => setDraft({ ...draft, ...next });
  const archivedRows = product.variants.filter(
    (v) => v.archivedAt && !draft.rows.some((r) => r.id === v.id),
  );
  const priceChanges = draft.rows.flatMap((r) => {
    const was = product.variants.find((v) => v.id === r.id);
    const now = parseMoneyInput(r.price);
    return was && now !== null && now !== was.price
      ? [{ name: was.name, was: was.price, now }]
      : [];
  });
  const droppedNames = draft.dropped.map(
    (vid) => product.variants.find((v) => v.id === vid)?.name ?? '',
  );

  /** Everything the one button saves, checked before it leaves the browser. */
  const collect = () => {
    const reject = (message: string) => {
      save.setError(message);
      return null;
    };
    if (!draft.name.trim()) return reject('Nhập tên món.');
    if (draft.rows.length === 0) return reject('Món phải còn ít nhất một size.');
    const variants: { id?: string; name: string; price: number }[] = [];
    for (const r of draft.rows) {
      const price = parseMoneyInput(r.price);
      if (!r.name.trim()) return reject('Mỗi size cần có tên.');
      if (price === null) return reject(`Giá size "${r.name}" phải là số nguyên đồng.`);
      variants.push({ ...(r.id ? { id: r.id } : {}), name: r.name.trim(), price });
    }
    const names = variants.map((v) => v.name.toLowerCase());
    if (new Set(names).size !== names.length) return reject('Hai size cùng tên; đổi tên một size.');
    return {
      categoryId: draft.categoryId,
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      isFeatured: draft.isFeatured,
      imageKey: draft.imageKey,
      variants,
      optionGroupIds: draft.groupIds,
    };
  };

  const submit = async () => {
    const body = collect();
    if (!body) return;
    setConfirmSave(false);
    const r = await save.run<{ product: ProductDetail }>(`/api/catalog/products/${product.id}`, {
      method: 'PUT',
      body,
    });
    if (r) {
      setProduct(r.product);
      setDraft(toDraft(r.product));
      setMsg({ kind: 'success', text: 'Đã lưu món.' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const askSave = () => {
    save.setError(null);
    if (!collect()) return;
    // Only consequences need a dialog: a new price, or a size leaving the menu.
    if (priceChanges.length || draft.dropped.length) setConfirmSave(true);
    else void submit();
  };

  const runArchive = async (archived: boolean) => {
    const r = await archive.run<{ product: ProductDetail }>(
      `/api/catalog/products/${product.id}/archive`,
      { body: { archived } },
    );
    setConfirmArchive(false);
    if (r) {
      setProduct(r.product);
      setDraft(toDraft(r.product));
      setMsg({
        kind: 'success',
        text: archived ? 'Đã lưu trữ món. Món không còn trên menu.' : 'Đã khôi phục món lên menu.',
      });
    }
  };

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const { key, url } = await uploadImage(file);
      patch({ imageKey: key, imageUrl: url });
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Không tải được ảnh.' });
    } finally {
      setUploading(false);
    }
  };

  const current = draft.groupIds.flatMap((gid) => groups.filter((g) => g.id === gid));
  const addable = groups.filter((g) => !draft.groupIds.includes(g.id));

  return (
    <section className="edit-page">
      <Link href="/owner/menu/products" className="back">
        ← Danh sách món
      </Link>
      <h1>
        {product.name}{' '}
        {product.archivedAt ? <span className="badge badge-off">Đã lưu trữ</span> : null}
      </h1>
      {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}

      <div className="panel">
        <h2>Thông tin</h2>
        <div className="field">
          <label htmlFor="cat">Danh mục</label>
          <select
            id="cat"
            value={draft.categoryId}
            onChange={(e) => patch({ categoryId: e.target.value })}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <Field
          label="Tên món"
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
        <Field
          label="Mô tả ngắn"
          value={draft.description}
          onChange={(e) => patch({ description: e.target.value })}
          maxLength={300}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={draft.isFeatured}
            onChange={(e) => patch({ isFeatured: e.target.checked })}
          />{' '}
          Hiện trong nhóm &ldquo;Nên thử&rdquo;
        </label>
      </div>

      <div className="panel">
        <h2>Ảnh</h2>
        <div className="photo-row">
          {draft.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- R2 public URL, resized server-side
            <img src={draft.imageUrl} alt={product.name} className="photo" />
          ) : (
            <span className="photo thumb-empty">Chưa có ảnh</span>
          )}
          <div className="actions-col">
            <label className={`btn btn-secondary ${uploading ? 'disabled' : ''}`}>
              {uploading ? <span className="spinner" aria-hidden /> : null}
              {draft.imageUrl ? 'Đổi ảnh' : 'Chọn ảnh'}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => void pickPhoto(e)}
                disabled={uploading}
              />
            </label>
            {draft.imageUrl ? (
              <Button variant="link" onClick={() => patch({ imageKey: null, imageUrl: null })}>
                Bỏ ảnh
              </Button>
            ) : null}
          </div>
        </div>
        <p className="muted small">
          Ảnh tự thu nhỏ trước khi tải lên. Nên chụp vuông, món ở giữa. Ảnh chỉ gắn vào món sau khi
          bấm Lưu.
        </p>
      </div>

      <div className="panel">
        <h2>Size và giá</h2>
        <ul className="list">
          {draft.rows.map((row, i) => (
            <li key={row.key} className="size-edit">
              <Field
                label={`Tên size ${i + 1}`}
                value={row.name}
                onChange={(e) =>
                  patch({
                    rows: draft.rows.map((x) =>
                      x.key === row.key ? { ...x, name: e.target.value } : x,
                    ),
                  })
                }
              />
              <div className="field">
                <label htmlFor={`price-${row.key}`}>Giá</label>
                <MoneyInput
                  id={`price-${row.key}`}
                  value={row.price}
                  onChange={(price) =>
                    patch({
                      rows: draft.rows.map((x) => (x.key === row.key ? { ...x, price } : x)),
                    })
                  }
                />
              </div>
              <div className="row-actions">
                {draft.rows.length > 1 ? (
                  <>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Đưa size ${row.name || i + 1} lên`}
                      disabled={i === 0}
                      onClick={() => patch({ rows: moved(draft.rows, i, -1) })}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Đưa size ${row.name || i + 1} xuống`}
                      disabled={i === draft.rows.length - 1}
                      onClick={() => patch({ rows: moved(draft.rows, i, 1) })}
                    >
                      ▼
                    </button>
                    <Button
                      variant="link"
                      onClick={() =>
                        patch({
                          rows: draft.rows.filter((x) => x.key !== row.key),
                          dropped: row.id ? [...draft.dropped, row.id] : draft.dropped,
                        })
                      }
                    >
                      Bỏ size
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        <Button
          disabled={draft.rows.length >= MAX_SIZES}
          title={draft.rows.length >= MAX_SIZES ? `Tối đa ${MAX_SIZES} size một món` : undefined}
          onClick={() => {
            newRow.current += 1;
            patch({
              rows: [...draft.rows, { key: `new-${newRow.current}`, name: '', price: '' }],
            });
          }}
        >
          + Thêm size
        </Button>
        {droppedNames.length ? (
          <p className="muted small">
            Sẽ lưu trữ khi lưu: {droppedNames.join(', ')}.{' '}
            <button type="button" className="btn btn-link" onClick={() => patch({ dropped: [] })}>
              Hoàn tác
            </button>
          </p>
        ) : null}
        {archivedRows.length ? (
          <p className="muted small">
            Size đã lưu trữ:{' '}
            {archivedRows.map((v) => (
              <button
                key={v.id}
                type="button"
                className="btn btn-link"
                onClick={() =>
                  patch({
                    rows: [
                      ...draft.rows,
                      {
                        key: v.id,
                        id: v.id,
                        name: v.name,
                        price: groupDigits(String(v.price)),
                      },
                    ],
                    dropped: draft.dropped.filter((x) => x !== v.id),
                  })
                }
              >
                {v.name} (khôi phục)
              </button>
            ))}
          </p>
        ) : null}
      </div>

      <div className="panel">
        <h2>Nhóm tùy chọn</h2>
        <p className="muted small">
          Nhóm dùng chung cho nhiều món; sửa nội dung nhóm ở tab &ldquo;Tùy chọn&rdquo;.
        </p>
        {current.length === 0 ? <p className="muted">Món chưa có nhóm tùy chọn nào.</p> : null}
        <ol className="list">
          {current.map((g, i) => (
            <li key={g.id} className="list-item static">
              <div className="grow">
                <strong>{g.name}</strong>
                <span className="muted small">
                  {g.isRequired ? 'Bắt buộc' : 'Không bắt buộc'} · chọn {g.minSelect}–{g.maxSelect}
                </span>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Đưa ${g.name} lên`}
                  disabled={i === 0}
                  onClick={() => patch({ groupIds: moved(draft.groupIds, i, -1) })}
                >
                  ▲
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Đưa ${g.name} xuống`}
                  disabled={i === current.length - 1}
                  onClick={() => patch({ groupIds: moved(draft.groupIds, i, 1) })}
                >
                  ▼
                </button>
                <Button
                  variant="link"
                  onClick={() => patch({ groupIds: draft.groupIds.filter((x) => x !== g.id) })}
                >
                  Bỏ khỏi món
                </Button>
              </div>
            </li>
          ))}
        </ol>
        {addable.length ? (
          <div className="inline-form">
            <div className="field">
              <label htmlFor="add-group">Thêm nhóm</label>
              <select
                id="add-group"
                value=""
                onChange={(e) =>
                  e.target.value && patch({ groupIds: [...draft.groupIds, e.target.value] })
                }
              >
                <option value="">Chọn nhóm…</option>
                {addable.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}
      </div>

      {save.error ? <Notice kind="error">{save.error}</Notice> : null}
      {archive.error ? <Notice kind="error">{archive.error}</Notice> : null}

      {/* One save for the whole screen, archive beside it (Review 6.12). Sticky so it is reachable
          with the thumb on a phone however long the form gets. */}
      <div className="form-actions">
        <p className="form-actions-hint" aria-live="polite">
          {dirty ? 'Có thay đổi chưa lưu' : 'Đã lưu mọi thay đổi'}
        </p>
        <div className="form-actions-row">
          <Button
            variant="primary"
            busy={save.busy}
            disabled={!dirty || archive.busy}
            onClick={askSave}
            writes
          >
            Lưu
          </Button>
          {product.archivedAt ? (
            <Button
              variant="secondary"
              busy={archive.busy}
              onClick={() => void runArchive(false)}
              writes
            >
              Khôi phục món
            </Button>
          ) : (
            <Button
              variant="danger"
              disabled={save.busy}
              onClick={() => setConfirmArchive(true)}
              writes
            >
              Lưu trữ
            </Button>
          )}
        </div>
      </div>

      <Confirm
        open={confirmSave}
        title="Lưu thay đổi?"
        confirmLabel="Lưu"
        busy={save.busy}
        onConfirm={() => void submit()}
        onCancel={() => setConfirmSave(false)}
      >
        {priceChanges.length ? (
          <>
            <p>Giá mới áp dụng cho đơn từ bây giờ; đơn cũ giữ nguyên giá đã bán:</p>
            <ul>
              {priceChanges.map((c) => (
                <li key={c.name}>
                  <strong>{c.name}</strong>: {formatVnd(c.was)} →{' '}
                  <strong>{formatVnd(c.now)}</strong>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {droppedNames.length ? (
          <p>
            Size <strong>{droppedNames.join(', ')}</strong> được lưu trữ: khách không gọi được nữa,
            đơn cũ vẫn giữ nguyên tên và giá đã bán.
          </p>
        ) : null}
      </Confirm>

      <Confirm
        open={confirmArchive}
        title="Lưu trữ món?"
        confirmLabel="Lưu trữ"
        danger
        busy={archive.busy}
        onConfirm={() => void runArchive(true)}
        onCancel={() => setConfirmArchive(false)}
      >
        <p>
          <strong>{product.name}</strong> biến mất khỏi menu khách. Đơn và báo cáo cũ vẫn giữ nguyên
          tên và giá đã bán. Có thể khôi phục lại sau.
          {dirty ? ' Các thay đổi chưa lưu trên màn hình này sẽ bị bỏ.' : ''}
        </p>
      </Confirm>
    </section>
  );
}
