'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { OwnerOnly } from '@/components/app-shell';
import { useSession } from '@/components/session';
import { Button, Confirm, ErrorBox, Field, Loading, Notice, PasswordField } from '@/components/ui';
import { ApiError, api, errorMessage, newKey } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ROLE_LABEL, type Account, type AccountRole } from '@/lib/types';

/** O-09 · Chi tiết tài khoản. Never shows a password or PIN (REQ-ACC-02). */
export default function AccountDetailPage() {
  return (
    <OwnerOnly>
      <AccountDetail />
    </OwnerOnly>
  );
}

type Action =
  | { kind: 'role'; role: AccountRole }
  | { kind: 'active'; isActive: boolean }
  | { kind: 'reset-pin' }
  | { kind: 'logout-all' }
  | { kind: 'reset-password'; temporaryPassword: string };

function AccountDetail() {
  const { id } = useParams<{ id: string }>();
  const { me } = useSession();
  const [account, setAccount] = useState<Account | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ action: Action; key: string } | null>(null);
  const [info, setInfo] = useState({ fullName: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [infoBusy, setInfoBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  const apply = useCallback((a: Account) => {
    setAccount(a);
    setInfo({ fullName: a.fullName, phone: a.phone });
  }, []);
  const load = useCallback(async () => {
    setLoadError(null);
    try {
      apply((await api<{ account: Account }>(`/api/accounts/${id}`)).account);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [id, apply]);
  useEffect(() => {
    void load();
  }, [load]);

  if (loadError) return <ErrorBox message={loadError} onRetry={() => void load()} />;
  if (!account) return <Loading />;
  const self = account.id === me.account.id;

  const ask = (action: Action) => {
    setMsg(null);
    setPending({ action, key: newKey() });
  };

  const infoDirty = info.fullName !== account.fullName || info.phone !== account.phone;
  const saveInfo = async () => {
    setInfoBusy(true);
    setMsg(null);
    try {
      const r = await api<{ account: Account }>(`/api/accounts/${account.id}`, {
        method: 'PATCH',
        body: info,
        idempotencyKey: newKey(),
      });
      apply(r.account);
      setMsg({ kind: 'success', text: 'Đã lưu thông tin tài khoản.' });
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    } finally {
      setInfoBusy(false);
    }
  };

  const run = async () => {
    if (!pending) return;
    const { action, key } = pending;
    setBusy(true);
    try {
      const path = `/api/accounts/${account.id}`;
      const r =
        action.kind === 'role'
          ? await api<{ account: Account }>(path, {
              method: 'PATCH',
              body: { role: action.role },
              idempotencyKey: key,
            })
          : action.kind === 'active'
            ? await api<{ account: Account }>(`${path}/active`, {
                body: { isActive: action.isActive },
                idempotencyKey: key,
              })
            : action.kind === 'reset-password'
              ? await api<{ account: Account }>(`${path}/reset-password`, {
                  body: { temporaryPassword: action.temporaryPassword },
                  idempotencyKey: key,
                })
              : await api<{ account: Account }>(`${path}/${action.kind}`, {
                  body: {},
                  idempotencyKey: key,
                });
      setPending(null);
      // Acting on my own account ends my own session (token_version + 1).
      if (self && action.kind !== 'reset-pin') {
        window.location.assign('/login');
        return;
      }
      apply(r.account);
      setMsg({ kind: 'success', text: DONE[action.kind] });
    } catch (err) {
      setPending(null);
      setMsg({ kind: 'error', text: errorMessage(err) });
      if (err instanceof ApiError && err.code === 'LAST_OWNER') void load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <Link href="/owner/accounts" className="back">
        ← Danh sách tài khoản
      </Link>
      <h1>
        {account.fullName}{' '}
        {account.isActive ? null : <span className="badge badge-off">Đã vô hiệu</span>}
      </h1>
      {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}

      <dl className="facts">
        <dt>Vai trò</dt>
        <dd>{ROLE_LABEL[account.role]}</dd>
        <dt>Đăng nhập gần nhất</dt>
        <dd>{formatDateTime(account.lastLoginAt)}</dd>
        <dt>Mật khẩu</dt>
        <dd>
          {account.mustChangePassword ? 'Mật khẩu tạm, chờ người dùng đổi' : 'Người dùng đã tự đặt'}
        </dd>
        <dt>PIN</dt>
        <dd>{account.hasPin ? 'Đã đặt' : 'Chưa đặt'}</dd>
      </dl>

      <div className="panel">
        <h2>Thông tin</h2>
        <Field
          label="Họ tên"
          value={info.fullName}
          onChange={(e) => setInfo({ ...info, fullName: e.target.value })}
        />
        <Field
          label="Số điện thoại"
          type="tel"
          inputMode="numeric"
          value={info.phone}
          onChange={(e) => setInfo({ ...info, phone: e.target.value })}
        />
      </div>

      <div className="panel">
        <h2>Vai trò</h2>
        <div className="segmented">
          {(['STAFF', 'OWNER'] as const).map((r) => (
            <button
              key={r}
              type="button"
              className={account.role === r ? 'on' : ''}
              aria-pressed={account.role === r}
              onClick={() => account.role !== r && ask({ kind: 'role', role: r })}
            >
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
      </div>

      <ResetPassword
        onSubmit={(temporaryPassword) => ask({ kind: 'reset-password', temporaryPassword })}
      />

      <div className="panel">
        <h2>Đăng nhập</h2>
        <div className="actions-col">
          <Button onClick={() => ask({ kind: 'reset-pin' })} writes>
            Đặt lại PIN
          </Button>
          <Button onClick={() => ask({ kind: 'logout-all' })} writes>
            Đăng xuất mọi thiết bị
          </Button>
        </div>
      </div>

      {/* One save for the info above, next to the account's on/off switch (Review 6.12). */}
      <div className="form-actions">
        <p className="form-actions-hint" aria-live="polite">
          {infoDirty ? 'Có thay đổi chưa lưu' : 'Đã lưu mọi thay đổi'}
        </p>
        <div className="form-actions-row">
          <Button
            variant="primary"
            busy={infoBusy}
            disabled={!infoDirty || busy}
            onClick={() => void saveInfo()}
            writes
          >
            Lưu
          </Button>
          {account.isActive ? (
            <Button
              variant="danger"
              disabled={infoBusy}
              onClick={() => ask({ kind: 'active', isActive: false })}
              writes
            >
              Vô hiệu
            </Button>
          ) : (
            <Button
              variant="secondary"
              disabled={infoBusy}
              onClick={() => ask({ kind: 'active', isActive: true })}
              writes
            >
              Kích hoạt lại
            </Button>
          )}
        </div>
      </div>

      {pending ? (
        <Confirm
          open
          title={TITLE[pending.action.kind]}
          confirmLabel={CONFIRM[pending.action.kind]}
          danger={
            pending.action.kind !== 'reset-pin' &&
            !(pending.action.kind === 'active' && pending.action.isActive)
          }
          busy={busy}
          onConfirm={() => void run()}
          onCancel={() => setPending(null)}
        >
          {consequence(pending.action, account, self)}
        </Confirm>
      ) : null}
    </section>
  );
}

const TITLE: Record<Action['kind'], string> = {
  role: 'Đổi vai trò?',
  active: 'Đổi trạng thái tài khoản?',
  'reset-pin': 'Đặt lại PIN?',
  'logout-all': 'Đăng xuất mọi thiết bị?',
  'reset-password': 'Đặt lại mật khẩu?',
};
const CONFIRM: Record<Action['kind'], string> = {
  role: 'Đổi vai trò',
  active: 'Xác nhận',
  'reset-pin': 'Đặt lại PIN',
  'logout-all': 'Đăng xuất tất cả',
  'reset-password': 'Đặt lại mật khẩu',
};
const DONE: Record<Action['kind'], string> = {
  role: 'Đã đổi vai trò. Người dùng phải đăng nhập lại.',
  active: 'Đã cập nhật trạng thái.',
  'reset-pin': 'Đã xóa PIN. Người dùng sẽ tự đặt PIN mới.',
  'logout-all': 'Đã đăng xuất tài khoản khỏi mọi thiết bị.',
  'reset-password': 'Đã đặt mật khẩu tạm. Hãy báo mật khẩu tạm trực tiếp cho người dùng.',
};

function consequence(a: Action, account: Account, self: boolean): ReactNode {
  const you = self ? ' Đây là tài khoản của bạn: bạn sẽ bị đăng xuất ngay.' : '';
  switch (a.kind) {
    case 'role':
      return (
        <p>
          {account.fullName} sẽ thành <strong>{ROLE_LABEL[a.role]}</strong>.{' '}
          {a.role === 'OWNER'
            ? 'Chủ quán được xem doanh thu, hoàn tiền, hủy bill và quản lý tài khoản.'
            : 'Tài khoản sẽ mất quyền xem doanh thu, hoàn tiền và quản lý tài khoản.'}{' '}
          Mọi máy đang đăng nhập tài khoản này bị đăng xuất.{you}
        </p>
      );
    case 'active':
      return a.isActive ? (
        <p>{account.fullName} đăng nhập lại được bằng mật khẩu hiện có.</p>
      ) : (
        <p>
          {account.fullName} bị đăng xuất ngay trên mọi máy và không đăng nhập được nữa. Lịch sử
          thao tác vẫn giữ nguyên.{you}
        </p>
      );
    case 'reset-pin':
      return (
        <p>
          PIN cũ bị xóa. {account.fullName} phải tự đặt PIN mới; trong lúc đó không đăng nhập bằng
          PIN được.
        </p>
      );
    case 'logout-all':
      return (
        <p>
          Mọi máy đang đăng nhập {account.fullName} bị đăng xuất ngay và mất đăng nhập bằng PIN cho
          đến khi đăng nhập lại bằng mật khẩu.{you}
        </p>
      );
    case 'reset-password':
      return (
        <p>
          {account.fullName} bị đăng xuất trên mọi máy, phải đăng nhập bằng mật khẩu tạm rồi tự đặt
          mật khẩu mới.{you}
        </p>
      );
  }
}

function ResetPassword({ onSubmit }: { onSubmit: (pw: string) => void }) {
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="panel"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if ([...pw].length < 8) return setError('Mật khẩu tạm cần từ 8 ký tự trở lên.');
        setError(null);
        onSubmit(pw);
        setPw('');
      }}
    >
      <h2>Đặt lại mật khẩu</h2>
      <PasswordField
        label="Mật khẩu tạm mới"
        autoComplete="new-password"
        value={pw}
        onChange={(e) => setPw(e.target.value)}
        error={error}
      />
      <Button type="submit" writes>
        Đặt lại mật khẩu
      </Button>
    </form>
  );
}
