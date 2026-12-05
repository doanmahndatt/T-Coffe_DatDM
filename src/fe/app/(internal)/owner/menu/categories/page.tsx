'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { moved, useAction } from '@/components/catalog-ui';
import { Button, Empty, ErrorBox, Field, Loading, Notice } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { Category } from '@/lib/types';

/**
 * O-02 · Danh mục. Order saves as soon as an item moves (▲▼ buttons: drag & drop does not work
 * reliably with touch). No delete — archive only (INV-04); a category with products on the
 * menu cannot be archived.
 */
export default function CategoriesPage() {
  const [items, setItems] = useState<Category[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const action = useAction();
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setItems(
        (
          await api<{ categories: Category[] }>(
            `/api/catalog/categories${showArchived ? '?archived=1' : ''}`,
          )
        ).categories,
      );
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [showArchived]);
  useEffect(() => {
    void load();
  }, [load]);

  const active = items?.filter((c) => !c.archivedAt) ?? [];
  const archived = items?.filter((c) => c.archivedAt) ?? [];

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setDone(null);
    if (!newName.trim()) return action.setError('Nhập tên danh mục.');
    if (await action.run('/api/catalog/categories', { body: { name: newName } })) {
      setNewName('');
      setDone('Đã thêm danh mục.');
      await load();
    }
  };

  const move = async (index: number, delta: -1 | 1) => {
    const next = moved(active, index, delta);
    if (next === active) return;
    setItems([...next, ...archived]); // optimistic; reload on failure
    const ok = await action.run('/api/catalog/reorder', {
      body: { kind: 'category', ids: next.map((c) => c.id) },
    });
    if (!ok) await load();
  };

  const rename = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (
      await action.run(`/api/catalog/categories/${editing.id}`, {
        method: 'PATCH',
        body: { name: editing.name },
      })
    ) {
      setEditing(null);
      await load();
    }
  };

  const archive = async (c: Category, value: boolean) => {
    setDone(null);
    if (
      await action.run(`/api/catalog/categories/${c.id}/archive`, { body: { archived: value } })
    ) {
      setDone(value ? `Đã lưu trữ "${c.name}".` : `Đã khôi phục "${c.name}".`);
      await load();
    }
  };

  return (
    <section>
      <h1>Danh mục</h1>
      <form className="panel inline-form" onSubmit={add} noValidate>
        <Field
          label="Thêm danh mục"
          placeholder="Ví dụ: Cà phê"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <Button type="submit" variant="primary" busy={action.busy} writes>
          Thêm
        </Button>
      </form>
      {action.error ? <Notice kind="error">{action.error}</Notice> : null}
      {done ? <Notice kind="success">{done}</Notice> : null}

      {loadError ? (
        <ErrorBox message={loadError} onRetry={() => void load()} />
      ) : !items ? (
        <Loading />
      ) : active.length === 0 ? (
        <Empty>Chưa có danh mục. Thêm danh mục đầu tiên ở trên, ví dụ "Cà phê".</Empty>
      ) : (
        <ol className="list reorder-list">
          {active.map((c, i) => (
            <li key={c.id} className="list-item static">
              {editing?.id === c.id ? (
                <form className="inline-form grow" onSubmit={rename}>
                  <Field
                    label="Tên mới"
                    value={editing.name}
                    onChange={(e) => setEditing({ id: c.id, name: e.target.value })}
                    autoFocus
                  />
                  <Button type="submit" variant="primary" busy={action.busy} writes>
                    Lưu
                  </Button>
                  <Button type="button" variant="link" onClick={() => setEditing(null)}>
                    Hủy
                  </Button>
                </form>
              ) : (
                <>
                  <div className="grow">
                    <strong>{c.name}</strong>
                    <span className="muted small">
                      {c.activeProducts} món · {c.availableProducts} còn hàng
                    </span>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Đưa ${c.name} lên`}
                      disabled={i === 0 || action.busy}
                      onClick={() => void move(i, -1)}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Đưa ${c.name} xuống`}
                      disabled={i === active.length - 1 || action.busy}
                      onClick={() => void move(i, 1)}
                    >
                      ▼
                    </button>
                    <Button variant="link" onClick={() => setEditing({ id: c.id, name: c.name })}>
                      Đổi tên
                    </Button>
                    <Button
                      variant="link"
                      onClick={() => void archive(c, true)}
                      disabled={c.activeProducts > 0}
                      title={c.activeProducts > 0 ? 'Danh mục còn món đang bán' : undefined}
                    >
                      Lưu trữ
                    </Button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      )}

      <label className="check">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
        />{' '}
        Hiện danh mục đã lưu trữ
      </label>
      {showArchived && archived.length ? (
        <ul className="list">
          {archived.map((c) => (
            <li key={c.id} className="list-item static inactive">
              <div className="grow">
                <strong>{c.name}</strong> <span className="badge badge-off">Đã lưu trữ</span>
              </div>
              <Button variant="link" onClick={() => void archive(c, false)}>
                Khôi phục
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
