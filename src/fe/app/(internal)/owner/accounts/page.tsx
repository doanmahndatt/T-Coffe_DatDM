'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { OwnerOnly } from '@/components/app-shell';
import { Button, Empty, ErrorBox, Field, Loading, Notice, PasswordField } from '@/components/ui';
import { api, errorMessage, newKey } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ROLE_LABEL, type Account, type AccountRole } from '@/lib/types';

/** O-08 · Danh sách tài khoản. No delete button anywhere (INV-04); inactive accounts stay listed. */
export default function AccountsPage() {
  return (
    <OwnerOnly>
      <AccountList />
    </OwnerOnly>
  );
}

function AccountList() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setAccounts((await api<{ accounts: Account[] }>('/api/accounts')).accounts);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section>
      <div className="section-head">
        <h1>Tài khoản</h1>
        {!adding ? (
          <Button variant="primary" onClick={() => setAdding(true)}>
            + Thêm tài khoản
          </Button>
        ) : null}
      </div>
      {adding ? (
        <AddAccount
          onDone={() => {
            setAdding(false);
            void load();
          }}
          onCancel={() => setAdding(false)}
        />
      ) : null}
      {error ? (
        <ErrorBox message={error} onRetry={() => void load()} />
      ) : !accounts ? (
        <Loading />
      ) : accounts.length === 0 ? (
        <Empty>Chưa có tài khoản nào.</Empty>
      ) : (
        <ul className="list">
          {accounts.map((a) => (
            <li key={a.id}>
              <Link
                href={`/owner/accounts/${a.id}`}
                className={`list-item ${a.isActive ? '' : 'inactive'}`}
              >
                <div>
                  <strong>{a.fullName}</strong>
                  <span className="muted">{a.phone}</span>
                </div>
                <div className="list-meta">
                  <span className={`badge badge-${a.role.toLowerCase()}`}>
                    {ROLE_LABEL[a.role]}
                  </span>
                  <span className={`badge ${a.isActive ? 'badge-ok' : 'badge-off'}`}>
                    {a.isActive ? 'Đang hoạt động' : 'Đã vô hiệu'}
                  </span>
                  {a.isActive && (a.mustChangePassword || !a.hasPin) ? (
                    <span className="badge badge-warn">Chưa đăng nhập lần đầu</span>
                  ) : null}
                  <span className="muted small">
                    Đăng nhập gần nhất: {formatDateTime(a.lastLoginAt)}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AddAccount({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<AccountRole>('STAFF');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One key per filled-in form: a retry after a network error does not create a second account.
  const key = useRef(newKey());
  useEffect(() => {
    key.current = newKey();
  }, [fullName, phone, role, password]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return setError('Nhập họ tên.');
    if ([...password].length < 8) return setError('Mật khẩu tạm cần từ 8 ký tự trở lên.');
    setBusy(true);
    setError(null);
    try {
      await api('/api/accounts', {
        body: { fullName, phone, role, temporaryPassword: password },
        idempotencyKey: key.current,
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>Thêm tài khoản</h2>
      <Field
        label="Họ tên"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        autoFocus
      />
      <Field
        label="Số điện thoại"
        type="tel"
        inputMode="numeric"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
      />
      <fieldset className="field">
        <legend>Vai trò</legend>
        <div className="segmented">
          {(['STAFF', 'OWNER'] as const).map((r) => (
            <label key={r} className={role === r ? 'on' : ''}>
              <input
                type="radio"
                name="role"
                value={r}
                checked={role === r}
                onChange={() => setRole(r)}
              />
              {ROLE_LABEL[r]}
            </label>
          ))}
        </div>
      </fieldset>
      <PasswordField
        label="Mật khẩu tạm"
        autoComplete="new-password"
        hint="Từ 8 ký tự. Người dùng phải đổi mật khẩu và tự đặt PIN ở lần đăng nhập đầu."
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="actions">
        <Button type="submit" variant="primary" busy={busy} writes>
          Tạo tài khoản
        </Button>
        <Button type="button" variant="link" onClick={onCancel} disabled={busy}>
          Hủy
        </Button>
      </div>
    </form>
  );
}
