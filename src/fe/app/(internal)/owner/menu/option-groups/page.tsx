'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AvailabilitySwitch, MoneyInput, moved, useAction } from '@/components/catalog-ui';
import { Button, Confirm, Empty, ErrorBox, Field, Loading, Notice } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatVnd, groupDigits, parseMoneyInput } from '@/lib/money';
import type { Modifier, OptionGroup } from '@/lib/types';

interface GroupForm {
  name: string;
  isRequired: boolean;
  minSelect: string;
  maxSelect: string;
}

const EMPTY_FORM: GroupForm = { name: '', isRequired: false, minSelect: '0', maxSelect: '1' };

/** Client-side mirror of the server rules (REQ-PRD-04): required ⇔ min ≥ 1, min ≤ max, max ≥ 1. */
function toConfig(
  f: GroupForm,
): { error: string } | { name: string; isRequired: boolean; minSelect: number; maxSelect: number } {
  const minSelect = Number(f.minSelect);
  const maxSelect = Number(f.maxSelect);
  if (!f.name.trim()) return { error: 'Nhập tên nhóm.' };
  if (
    !Number.isInteger(minSelect) ||
    !Number.isInteger(maxSelect) ||
    minSelect < 0 ||
    maxSelect < 1
  ) {
    return { error: 'Số chọn tối thiểu từ 0, tối đa từ 1.' };
  }
  if (minSelect > maxSelect) return { error: 'Tối thiểu không được lớn hơn tối đa.' };
  if (f.isRequired && minSelect < 1) return { error: 'Nhóm bắt buộc phải chọn tối thiểu 1.' };
  if (!f.isRequired && minSelect > 0) return { error: 'Nhóm không bắt buộc có tối thiểu là 0.' };
  return { name: f.name, isRequired: f.isRequired, minSelect, maxSelect };
}

/**
 * O-05 · Nhóm tùy chọn. Groups are shared: editing a price here changes it for every product
 * that uses the group, so the confirmation says how many products are affected.
 */
export default function OptionGroupsPage() {
  const [groups, setGroups] = useState<OptionGroup[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState<GroupForm | null>(null);
  const action = useAction();

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setGroups(
        (
          await api<{ optionGroups: OptionGroup[] }>(
            `/api/catalog/option-groups${showArchived ? '?archived=1' : ''}`,
          )
        ).optionGroups,
      );
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [showArchived]);
  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!creating) return;
    const c = toConfig(creating);
    if ('error' in c) return action.setError(c.error);
    if (await action.run('/api/catalog/option-groups', { body: c })) {
      setCreating(null);
      await load();
    }
  };

  const active = groups?.filter((g) => !g.archivedAt) ?? [];
  const archived = groups?.filter((g) => g.archivedAt) ?? [];

  return (
    <section>
      <div className="section-head">
        <h1>Nhóm tùy chọn</h1>
        {!creating ? (
          <Button variant="primary" onClick={() => setCreating(EMPTY_FORM)}>
            + Thêm nhóm
          </Button>
        ) : null}
      </div>
      <p className="muted small">
        Ví dụ: "Mức đường" (bắt buộc, chọn 1), "Topping" (không bắt buộc, chọn 0–3). Một nhóm dùng
        chung cho nhiều món.
      </p>
      {creating ? (
        <form className="panel" onSubmit={create} noValidate>
          <h2>Nhóm mới</h2>
          <GroupFields form={creating} onChange={setCreating} />
          {action.error ? <Notice kind="error">{action.error}</Notice> : null}
          <div className="row-actions">
            <Button type="submit" variant="primary" busy={action.busy} writes>
              Tạo nhóm
            </Button>
            <Button type="button" variant="link" onClick={() => setCreating(null)}>
              Hủy
            </Button>
          </div>
        </form>
      ) : null}

      {loadError ? (
        <ErrorBox message={loadError} onRetry={() => void load()} />
      ) : !groups ? (
        <Loading />
      ) : active.length === 0 ? (
        <Empty>Chưa có nhóm tùy chọn nào.</Empty>
      ) : (
        active.map((g) => <GroupPanel key={g.id} group={g} reload={load} />)
      )}

      <label className="check">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
        />{' '}
        Hiện nhóm đã lưu trữ
      </label>
      {showArchived && archived.length ? (
        <ul className="list">
          {archived.map((g) => (
            <ArchivedGroup key={g.id} group={g} reload={load} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function GroupFields({ form, onChange }: { form: GroupForm; onChange: (f: GroupForm) => void }) {
  return (
    <>
      <Field
        label="Tên nhóm"
        value={form.name}
        onChange={(e) => onChange({ ...form, name: e.target.value })}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={form.isRequired}
          onChange={(e) =>
            onChange({
              ...form,
              isRequired: e.target.checked,
              minSelect: e.target.checked ? (form.minSelect === '0' ? '1' : form.minSelect) : '0',
            })
          }
        />{' '}
        Bắt buộc chọn
      </label>
      <div className="inline-form">
        <Field
          label="Chọn tối thiểu"
          type="number"
          inputMode="numeric"
          min={0}
          value={form.minSelect}
          disabled={!form.isRequired}
          onChange={(e) => onChange({ ...form, minSelect: e.target.value })}
        />
        <Field
          label="Chọn tối đa"
          type="number"
          inputMode="numeric"
          min={1}
          value={form.maxSelect}
          onChange={(e) => onChange({ ...form, maxSelect: e.target.value })}
        />
      </div>
    </>
  );
}

function GroupPanel({ group, reload }: { group: OptionGroup; reload: () => Promise<void> }) {
  const action = useAction();
  const [editing, setEditing] = useState<GroupForm | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [modEdit, setModEdit] = useState<{ m: Modifier; name: string; price: string } | null>(null);
  const [priceConfirm, setPriceConfirm] = useState<{
    m: Modifier;
    name: string;
    price: number;
  } | null>(null);
  const [adding, setAdding] = useState({ name: '', price: '' });
  const mods = group.modifiers.filter((m) => !m.archivedAt);
  const archivedMods = group.modifiers.filter((m) => m.archivedAt);

  const saveGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const c = toConfig(editing);
    if ('error' in c) return action.setError(c.error);
    if (await action.run(`/api/catalog/option-groups/${group.id}`, { method: 'PATCH', body: c })) {
      setEditing(null);
      await reload();
    }
  };

  const archiveGroup = async (archived: boolean) => {
    const ok = await action.run(`/api/catalog/option-groups/${group.id}/archive`, {
      body: { archived },
    });
    setArchiving(false);
    if (ok) await reload();
  };

  const addModifier = async (e: FormEvent) => {
    e.preventDefault();
    const priceDelta = adding.price.trim() === '' ? 0 : parseMoneyInput(adding.price);
    if (!adding.name.trim()) return action.setError('Nhập tên tùy chọn.');
    if (priceDelta === null)
      return action.setError('Giá cộng thêm phải là số nguyên đồng (để trống nếu 0đ).');
    if (
      await action.run(`/api/catalog/option-groups/${group.id}/modifiers`, {
        body: { name: adding.name, priceDelta },
      })
    ) {
      setAdding({ name: '', price: '' });
      await reload();
    }
  };

  const askSaveModifier = (e: FormEvent) => {
    e.preventDefault();
    if (!modEdit) return;
    const price = modEdit.price.trim() === '' ? 0 : parseMoneyInput(modEdit.price);
    if (price === null) return action.setError('Giá cộng thêm phải là số nguyên đồng.');
    if (!modEdit.name.trim()) return action.setError('Nhập tên tùy chọn.');
    if (price === modEdit.m.priceDelta && modEdit.name === modEdit.m.name) return setModEdit(null);
    setPriceConfirm({ m: modEdit.m, name: modEdit.name, price });
  };

  const saveModifier = async () => {
    if (!priceConfirm) return;
    const body: Record<string, unknown> = {};
    if (priceConfirm.name !== priceConfirm.m.name) body.name = priceConfirm.name;
    if (priceConfirm.price !== priceConfirm.m.priceDelta) body.priceDelta = priceConfirm.price;
    const ok = await action.run(`/api/catalog/modifiers/${priceConfirm.m.id}`, {
      method: 'PATCH',
      body,
    });
    setPriceConfirm(null);
    if (ok) {
      setModEdit(null);
      await reload();
    }
  };

  const toggle = async (m: Modifier, isAvailable: boolean) => {
    if (
      await action.run('/api/catalog/availability', {
        body: { kind: 'modifier', id: m.id, isAvailable },
      })
    )
      await reload();
  };
  const archiveModifier = async (m: Modifier, archived: boolean) => {
    if (await action.run(`/api/catalog/modifiers/${m.id}/archive`, { body: { archived } }))
      await reload();
  };
  const move = async (i: number, d: -1 | 1) => {
    const next = moved(mods, i, d);
    if (
      next !== mods &&
      (await action.run('/api/catalog/reorder', {
        body: { kind: 'modifier', ids: next.map((m) => m.id) },
      }))
    )
      await reload();
  };

  return (
    <div className="panel">
      {editing ? (
        <form onSubmit={saveGroup} noValidate>
          <GroupFields form={editing} onChange={setEditing} />
          <div className="row-actions">
            <Button type="submit" variant="primary" busy={action.busy} writes>
              Lưu nhóm
            </Button>
            <Button type="button" variant="link" onClick={() => setEditing(null)}>
              Hủy
            </Button>
          </div>
        </form>
      ) : (
        <div className="section-head">
          <div>
            <h2>{group.name}</h2>
            <span className="muted small">
              {group.isRequired ? 'Bắt buộc' : 'Không bắt buộc'} · chọn {group.minSelect}–
              {group.maxSelect} · dùng cho {group.productCount} món
            </span>
          </div>
          <div className="row-actions">
            <Button
              variant="link"
              onClick={() =>
                setEditing({
                  name: group.name,
                  isRequired: group.isRequired,
                  minSelect: String(group.minSelect),
                  maxSelect: String(group.maxSelect),
                })
              }
            >
              Sửa
            </Button>
            <Button
              variant="link"
              onClick={() => setArchiving(true)}
              disabled={group.productCount > 0}
              title={
                group.productCount > 0 ? 'Nhóm đang gắn với món, bỏ khỏi món trước' : undefined
              }
            >
              Lưu trữ
            </Button>
          </div>
        </div>
      )}
      {group.warnings.map((w) => (
        <Notice key={w} kind="warning">
          {w}
        </Notice>
      ))}
      {action.error ? <Notice kind="error">{action.error}</Notice> : null}

      <ul className="list">
        {mods.map((m, i) => (
          <li key={m.id} className="list-item static">
            {modEdit?.m.id === m.id ? (
              <form className="inline-form grow" onSubmit={askSaveModifier} noValidate>
                <Field
                  label="Tên"
                  value={modEdit.name}
                  onChange={(e) => setModEdit({ ...modEdit, name: e.target.value })}
                />
                <div className="field">
                  <label htmlFor={`m-${m.id}`}>Cộng thêm</label>
                  <MoneyInput
                    id={`m-${m.id}`}
                    value={modEdit.price}
                    onChange={(price) => setModEdit({ ...modEdit, price })}
                  />
                </div>
                <Button type="submit" variant="primary" writes>
                  Lưu
                </Button>
                <Button type="button" variant="link" onClick={() => setModEdit(null)}>
                  Hủy
                </Button>
              </form>
            ) : (
              <>
                <div className="grow">
                  <strong>{m.name}</strong>{' '}
                  <span className="money">
                    {m.priceDelta ? `+${formatVnd(m.priceDelta)}` : '0đ'}
                  </span>
                </div>
                <div className="row-actions">
                  <AvailabilitySwitch
                    label={`${group.name}: ${m.name}`}
                    checked={m.isAvailable}
                    busy={action.busy}
                    onChange={(x) => void toggle(m, x)}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Đưa ${m.name} lên`}
                    disabled={i === 0 || action.busy}
                    onClick={() => void move(i, -1)}
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Đưa ${m.name} xuống`}
                    disabled={i === mods.length - 1 || action.busy}
                    onClick={() => void move(i, 1)}
                  >
                    ▼
                  </button>
                  <Button
                    variant="link"
                    onClick={() =>
                      setModEdit({
                        m,
                        name: m.name,
                        price: m.priceDelta ? groupDigits(String(m.priceDelta)) : '',
                      })
                    }
                  >
                    Sửa
                  </Button>
                  <Button variant="link" onClick={() => void archiveModifier(m, true)}>
                    Lưu trữ
                  </Button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="inline-form" onSubmit={addModifier} noValidate>
        <Field
          label="Tùy chọn mới"
          placeholder="Trân châu"
          value={adding.name}
          onChange={(e) => setAdding({ ...adding, name: e.target.value })}
        />
        <div className="field">
          <label htmlFor={`add-${group.id}`}>Cộng thêm</label>
          <MoneyInput
            id={`add-${group.id}`}
            placeholder="0"
            value={adding.price}
            onChange={(price) => setAdding({ ...adding, price })}
          />
        </div>
        <Button type="submit" busy={action.busy} writes>
          + Thêm
        </Button>
      </form>
      {archivedMods.length ? (
        <p className="muted small">
          Đã lưu trữ:{' '}
          {archivedMods.map((m) => (
            <button
              key={m.id}
              type="button"
              className="btn btn-link"
              onClick={() => void archiveModifier(m, false)}
            >
              {m.name} (khôi phục)
            </button>
          ))}
        </p>
      ) : null}

      <Confirm
        open={priceConfirm !== null}
        title="Lưu thay đổi tùy chọn?"
        confirmLabel="Lưu"
        busy={action.busy}
        onConfirm={() => void saveModifier()}
        onCancel={() => setPriceConfirm(null)}
      >
        {priceConfirm && priceConfirm.price !== priceConfirm.m.priceDelta ? (
          <p>
            Giá <strong>{priceConfirm.m.name}</strong> đổi từ{' '}
            <strong>+{formatVnd(priceConfirm.m.priceDelta)}</strong> thành{' '}
            <strong>+{formatVnd(priceConfirm.price)}</strong> cho{' '}
            <strong>{group.productCount} món</strong> dùng nhóm này. Đơn cũ giữ nguyên giá đã bán.
          </p>
        ) : (
          <p>Đổi tên thành "{priceConfirm?.name}". Đơn cũ vẫn hiện tên cũ.</p>
        )}
      </Confirm>
      <Confirm
        open={archiving}
        title="Lưu trữ nhóm?"
        confirmLabel="Lưu trữ"
        danger
        busy={action.busy}
        onConfirm={() => void archiveGroup(true)}
        onCancel={() => setArchiving(false)}
      >
        <p>
          Nhóm <strong>{group.name}</strong> sẽ ẩn khỏi danh sách. Có thể khôi phục sau.
        </p>
      </Confirm>
    </div>
  );
}

function ArchivedGroup({ group, reload }: { group: OptionGroup; reload: () => Promise<void> }) {
  const action = useAction();
  return (
    <li className="list-item static inactive">
      <div className="grow">
        <strong>{group.name}</strong> <span className="badge badge-off">Đã lưu trữ</span>
        {action.error ? <span className="error-text">{action.error}</span> : null}
      </div>
      <Button
        variant="link"
        busy={action.busy}
        onClick={async () => {
          if (
            await action.run(`/api/catalog/option-groups/${group.id}/archive`, {
              body: { archived: false },
            })
          )
            await reload();
        }}
      >
        Khôi phục
      </Button>
    </li>
  );
}
