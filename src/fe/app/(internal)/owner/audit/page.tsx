'use client';

import { useCallback, useEffect, useState } from 'react';
import { OwnerOnly } from '@/components/app-shell';
import { Button, Empty, ErrorBox, Loading } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, vnToday } from '@/lib/format';
import { formatVnd } from '@/lib/money';
import { ROLE_LABEL, type Account, type ActorType, type AuditItem } from '@/lib/types';

/** O-14 · Nhật ký thao tác. Read-only: no edit or delete anywhere (REQ-LOG-03). */
export default function AuditPage() {
  return (
    <OwnerOnly>
      <AuditLog />
    </OwnerOnly>
  );
}

const ACTION_LABEL: Record<string, string> = {
  AUTH_LOGIN: 'Đăng nhập',
  AUTH_LOGOUT: 'Đăng xuất',
  ACCOUNT_CREATE: 'Tạo tài khoản',
  ACCOUNT_UPDATE: 'Sửa tài khoản',
  ACCOUNT_ACTIVATE: 'Kích hoạt tài khoản',
  ACCOUNT_DEACTIVATE: 'Vô hiệu tài khoản',
  ACCOUNT_PASSWORD_RESET: 'Đặt lại mật khẩu',
  ACCOUNT_PIN_RESET: 'Đặt lại PIN',
  ACCOUNT_LOGOUT_ALL: 'Đăng xuất mọi thiết bị',
  ACCOUNT_LOCKED: 'Khóa tạm do nhập sai nhiều lần',
  ACCOUNT_CREDENTIALS_SETUP: 'Thiết lập mật khẩu/PIN',
  ACCOUNT_PASSWORD_CHANGE: 'Tự đổi mật khẩu',
  ACCOUNT_PIN_CHANGE: 'Tự đổi PIN',
  SETTING_UPDATE: 'Đổi cài đặt',
  CATEGORY_CREATE: 'Thêm danh mục',
  CATEGORY_UPDATE: 'Đổi tên danh mục',
  CATEGORY_ARCHIVE: 'Lưu trữ danh mục',
  CATEGORY_UNARCHIVE: 'Khôi phục danh mục',
  CATALOG_REORDER: 'Đổi thứ tự',
  PRODUCT_CREATE: 'Thêm món',
  PRODUCT_UPDATE: 'Sửa món',
  PRODUCT_ARCHIVE: 'Lưu trữ món',
  PRODUCT_UNARCHIVE: 'Khôi phục món',
  PRODUCT_OPTION_GROUPS_SET: 'Đổi nhóm tùy chọn của món',
  VARIANT_CREATE: 'Thêm size',
  VARIANT_UPDATE: 'Sửa size',
  VARIANT_PRICE_CHANGE: 'Đổi giá size',
  VARIANT_ARCHIVE: 'Lưu trữ size',
  VARIANT_UNARCHIVE: 'Khôi phục size',
  OPTION_GROUP_CREATE: 'Thêm nhóm tùy chọn',
  OPTION_GROUP_UPDATE: 'Sửa nhóm tùy chọn',
  OPTION_GROUP_ARCHIVE: 'Lưu trữ nhóm tùy chọn',
  OPTION_GROUP_UNARCHIVE: 'Khôi phục nhóm tùy chọn',
  MODIFIER_CREATE: 'Thêm tùy chọn',
  MODIFIER_UPDATE: 'Sửa tùy chọn',
  MODIFIER_PRICE_CHANGE: 'Đổi giá tùy chọn',
  MODIFIER_ARCHIVE: 'Lưu trữ tùy chọn',
  MODIFIER_UNARCHIVE: 'Khôi phục tùy chọn',
  AVAILABILITY_CHANGE: 'Đổi còn hàng/hết hàng',
  CATALOG_IMPORT: 'Nhập thực đơn ban đầu',
};

const ACTOR_TYPE_LABEL: Record<ActorType, string> = {
  ACCOUNT: 'Tài khoản',
  GUEST_DEVICE: 'Thiết bị khách',
  BAR_DEVICE: 'Màn bar',
  SYSTEM: 'Hệ thống',
};

const FIELD_LABEL: Record<string, string> = {
  phone: 'Số điện thoại',
  fullName: 'Họ tên',
  role: 'Vai trò',
  isActive: 'Hoạt động',
  method: 'Cách đăng nhập',
  lockedUntil: 'Khóa đến',
  value: 'Giá trị',
  passwordChanged: 'Đã đổi mật khẩu',
  pinSet: 'Đã đặt PIN',
  via: 'Tạo bằng',
  name: 'Tên',
  sortOrder: 'Thứ tự',
  archivedAt: 'Lưu trữ lúc',
  categoryId: 'Danh mục',
  productId: 'Món',
  optionGroupId: 'Nhóm tùy chọn',
  optionGroupIds: 'Nhóm tùy chọn',
  description: 'Mô tả',
  imageKey: 'Ảnh',
  isAvailable: 'Còn hàng',
  isFeatured: 'Nên thử',
  price: 'Giá',
  priceDelta: 'Giá cộng thêm',
  isRequired: 'Bắt buộc',
  minSelect: 'Chọn tối thiểu',
  maxSelect: 'Chọn tối đa',
  variants: 'Size',
  order: 'Thứ tự',
};

function show(key: string, v: unknown): string {
  if (v === undefined || v === null) return '—';
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  if (key === 'role' && (v === 'OWNER' || v === 'STAFF')) return ROLE_LABEL[v];
  if (key === 'method') return v === 'PIN' ? 'PIN' : 'Mật khẩu';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return formatDateTime(v);
  if (typeof v === 'number')
    return key === 'price' || key === 'priceDelta' ? formatVnd(v) : v.toLocaleString('vi-VN');
  return typeof v === 'string' ? v : JSON.stringify(v);
}

const ENTITY_LABEL: Record<string, string> = {
  setting: 'Cài đặt',
  category: 'Danh mục',
  product: 'Món',
  product_variant: 'Size',
  option_group: 'Nhóm tùy chọn',
  modifier: 'Tùy chọn',
  catalog: 'Thực đơn',
};

/** Catalog rows carry the item's name in before/after, which reads better than a UUID. */
function entityName(i: AuditItem): string | null {
  for (const side of [i.after, i.before]) {
    if (side && typeof side === 'object' && 'name' in side && typeof side.name === 'string')
      return side.name;
  }
  return null;
}

function actorLabel(i: AuditItem): string {
  if (i.actorType === 'ACCOUNT') return i.actorName ?? 'Tài khoản không rõ';
  return ACTOR_TYPE_LABEL[i.actorType];
}

interface Filters {
  actor: string; // '' | 'SYSTEM' | account id
  action: string;
  from: string;
  to: string;
}

function AuditLog() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [filters, setFilters] = useState<Filters>({
    actor: '',
    action: '',
    from: vnToday(),
    to: vnToday(),
  });
  const [items, setItems] = useState<AuditItem[] | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    api<{ accounts: Account[] }>('/api/accounts')
      .then((r) => setAccounts(r.accounts))
      .catch(() => {});
  }, []);

  const fetchPage = useCallback(
    async (after: number | null) => {
      const q = new URLSearchParams();
      if (filters.actor === 'SYSTEM') q.set('actorType', 'SYSTEM');
      else if (filters.actor) q.set('actorId', filters.actor);
      if (filters.action) q.set('action', filters.action);
      if (filters.from) q.set('from', filters.from);
      if (filters.to) q.set('to', filters.to);
      if (after) q.set('cursor', String(after));
      q.set('limit', '50');
      return api<{ items: AuditItem[]; nextCursor: number | null }>(`/api/audit-logs?${q}`);
    },
    [filters],
  );

  const load = useCallback(async () => {
    setError(null);
    setItems(null);
    try {
      const page = await fetchPage(null);
      setItems(page.items);
      setCursor(page.nextCursor);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [fetchPage]);

  useEffect(() => {
    void load();
  }, [load]);

  const more = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(cursor);
      setItems((prev) => [...(prev ?? []), ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const set = (k: keyof Filters) => (e: { target: { value: string } }) =>
    setFilters((f) => ({ ...f, [k]: e.target.value }));

  return (
    <section>
      <h1>Nhật ký thao tác</h1>
      <div className="filters panel">
        <label>
          Người / thiết bị
          <select value={filters.actor} onChange={set('actor')}>
            <option value="">Tất cả</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.fullName}
                {a.isActive ? '' : ' (đã vô hiệu)'}
              </option>
            ))}
            <option value="SYSTEM">Hệ thống</option>
          </select>
        </label>
        <label>
          Loại thao tác
          <select value={filters.action} onChange={set('action')}>
            <option value="">Tất cả</option>
            {Object.entries(ACTION_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Từ ngày
          <input
            type="date"
            value={filters.from}
            max={filters.to || undefined}
            onChange={set('from')}
          />
        </label>
        <label>
          Đến ngày
          <input
            type="date"
            value={filters.to}
            min={filters.from || undefined}
            onChange={set('to')}
          />
        </label>
      </div>

      {error ? (
        <ErrorBox message={error} onRetry={() => void load()} />
      ) : !items ? (
        <Loading />
      ) : items.length === 0 ? (
        <Empty>Không có thao tác nào trong khoảng đã chọn. Thử đổi bộ lọc hoặc khoảng ngày.</Empty>
      ) : (
        <>
          <ul className="list audit">
            {items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  className="list-item"
                  aria-expanded={open === i.id}
                  onClick={() => setOpen(open === i.id ? null : i.id)}
                >
                  <div>
                    <strong>{ACTION_LABEL[i.action] ?? i.action}</strong>
                    <span className="muted">
                      {actorLabel(i)} · {formatDateTime(i.createdAt)}
                    </span>
                  </div>
                  <span className="muted small">
                    {i.entityType === 'account'
                      ? targetName(i, accounts)
                      : `${ENTITY_LABEL[i.entityType] ?? i.entityType} · ${entityName(i) ?? i.entityId}`}
                  </span>
                </button>
                {open === i.id ? <Diff before={i.before} after={i.after} /> : null}
              </li>
            ))}
          </ul>
          {cursor ? (
            <Button onClick={() => void more()} busy={loadingMore} className="wide">
              Xem thêm
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}

function targetName(i: AuditItem, accounts: Account[]): string {
  const a = accounts.find((x) => x.id === i.entityId);
  return a ? `Tài khoản: ${a.fullName}` : 'Tài khoản';
}

/** Before/after side by side, changed rows marked — not raw JSON (UIUX O-14). */
function Diff({ before, after }: { before: unknown; after: unknown }) {
  const b = (before && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === 'object' ? after : {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  if (keys.length === 0) return <p className="muted diff-empty">Không có chi tiết thêm.</p>;
  return (
    // A long value must scroll inside its own box, never push the page sideways (UIUX §7).
    <div className="table-scroll">
      <table className="diff">
        <thead>
          <tr>
            <th scope="col">Mục</th>
            <th scope="col">Trước</th>
            <th scope="col">Sau</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => {
            const changed = JSON.stringify(b[k]) !== JSON.stringify(a[k]) && k in b;
            return (
              <tr key={k} className={changed ? 'changed' : ''}>
                <th scope="row">
                  {FIELD_LABEL[k] ?? k}
                  {changed ? <span className="sr-only"> (đã đổi)</span> : null}
                </th>
                <td>{k in b ? show(k, b[k]) : '—'}</td>
                <td>
                  {show(k, a[k])}
                  {changed ? ' ✎' : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
