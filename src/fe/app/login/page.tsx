'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { PinPad } from '@/components/pin-pad';
import { Button, Field, Loading, Notice, PasswordField } from '@/components/ui';
import { ApiError, api, errorMessage } from '@/lib/api';

interface DeviceAccount {
  id: string;
  fullName: string;
}
interface LoginResponse {
  mustSetup: boolean;
}

/** After login: first-login setup or the home screen. */
function go(r: LoginResponse) {
  window.location.assign(r.mustSetup ? '/setup' : '/');
}

/**
 * S-01 · Đăng nhập. Cách 1: SĐT + mật khẩu (mọi máy). Cách 2: PIN, only on a device that already
 * logged in with the password (the server lists those accounts; an unknown device sees none).
 */
export default function LoginPage() {
  const [accounts, setAccounts] = useState<DeviceAccount[] | null>(null);
  const [mode, setMode] = useState<'password' | 'pin'>('password');
  const [picked, setPicked] = useState<DeviceAccount | null>(null);
  const [reason, setReason] = useState<string | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('reason') === 'pin') {
      setReason('Đã nhập sai PIN 5 lần. Vui lòng đăng nhập bằng mật khẩu.');
    }
    api<{ accounts: DeviceAccount[] }>('/api/auth/device-accounts', { noRedirect: true })
      .then((r) => {
        setAccounts(r.accounts);
        if (r.accounts.length > 0) setMode('pin');
      })
      .catch(() => setAccounts([]));
  }, []);

  return (
    <main className="auth-page">
      <h1>T-Coffee</h1>
      {reason ? <Notice kind="warning">{reason}</Notice> : null}
      {accounts === null ? (
        <Loading />
      ) : mode === 'pin' && accounts.length > 0 ? (
        picked ? (
          <PinLogin
            account={picked}
            onBack={() => setPicked(null)}
            onUsePassword={() => setMode('password')}
          />
        ) : (
          <section aria-labelledby="pick-title">
            <h2 id="pick-title">Chọn tài khoản</h2>
            <ul className="account-pick">
              {accounts.map((a) => (
                <li key={a.id}>
                  <Button variant="secondary" className="wide" onClick={() => setPicked(a)}>
                    {a.fullName}
                  </Button>
                </li>
              ))}
            </ul>
            <Button variant="link" onClick={() => setMode('password')}>
              Dùng mật khẩu
            </Button>
          </section>
        )
      ) : (
        <PasswordLogin onUsePin={accounts.length > 0 ? () => setMode('pin') : undefined} />
      )}
    </main>
  );
}

function PasswordLogin({ onUsePin }: { onUsePin?: () => void }) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!phone.trim() || !password) {
      setError('Nhập số điện thoại và mật khẩu.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      go(
        await api<LoginResponse>('/api/auth/login', {
          body: { phone, password },
          noRedirect: true,
        }),
      );
    } catch (err) {
      // Same message whether the phone exists or not (no account probing, UIUX S-01).
      setError(
        err instanceof ApiError && err.code === 'VALIDATION'
          ? 'Số điện thoại hoặc mật khẩu không đúng.'
          : errorMessage(err),
      );
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate aria-labelledby="pw-title">
      <h2 id="pw-title">Đăng nhập</h2>
      <Field
        label="Số điện thoại"
        type="tel"
        inputMode="numeric"
        autoComplete="username"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        autoFocus
      />
      <PasswordField
        label="Mật khẩu"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error ? <Notice kind="error">{error}</Notice> : null}
      <Button type="submit" variant="primary" className="wide" busy={busy} writes>
        Đăng nhập
      </Button>
      {onUsePin ? (
        <Button type="button" variant="link" onClick={onUsePin}>
          Đăng nhập bằng PIN
        </Button>
      ) : null}
    </form>
  );
}

function PinLogin({
  account,
  onBack,
  onUsePassword,
}: {
  account: DeviceAccount;
  onBack: () => void;
  onUsePassword: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const submit = async (pin: string) => {
    setBusy(true);
    setError(null);
    try {
      go(
        await api<LoginResponse>('/api/auth/login-pin', {
          body: { accountId: account.id, pin },
          noRedirect: true,
        }),
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DEVICE_NOT_TRUSTED') {
        setError('Máy này cần đăng nhập lại bằng mật khẩu.');
        onUsePassword();
      } else {
        setError(errorMessage(err));
      }
      setAttempt((a) => a + 1);
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="pin-title">
      <h2 id="pin-title">{account.fullName}</h2>
      <PinPad onComplete={(p) => void submit(p)} disabled={busy} resetSignal={attempt} />
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="row-links">
        <Button variant="link" onClick={onBack}>
          Chọn tài khoản khác
        </Button>
        <Button variant="link" onClick={onUsePassword}>
          Dùng mật khẩu
        </Button>
      </div>
    </section>
  );
}
