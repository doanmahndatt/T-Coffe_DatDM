'use client';

import { useState, type FormEvent } from 'react';
import { useSession } from '@/components/session';
import { Button, Confirm, Notice, PasswordField } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/types';

/** Own credentials: change password, change PIN, "Đăng xuất mọi thiết bị" (SRS 3.2). */
export default function MePage() {
  const { me } = useSession();
  return (
    <section>
      <h1>Tài khoản của tôi</h1>
      <dl className="facts">
        <dt>Họ tên</dt>
        <dd>{me.account.fullName}</dd>
        <dt>Số điện thoại</dt>
        <dd>{me.account.phone}</dd>
        <dt>Vai trò</dt>
        <dd>{ROLE_LABEL[me.account.role]}</dd>
        <dt>Phiên hết hạn lúc</dt>
        <dd>{formatDateTime(me.sessionExpiresAt)}</dd>
      </dl>
      <ChangePassword />
      <ChangePin />
      <LogoutEverywhere />
    </section>
  );
}

function ChangePassword() {
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if ([...pw].length < 8)
      return setMsg({ kind: 'error', text: 'Mật khẩu mới cần từ 8 ký tự trở lên.' });
    if (pw !== pw2) return setMsg({ kind: 'error', text: 'Hai mật khẩu mới không khớp.' });
    setBusy(true);
    setMsg(null);
    try {
      await api('/api/me/password', { body: { currentPassword: cur, newPassword: pw } });
      setCur('');
      setPw('');
      setPw2('');
      setMsg({ kind: 'success', text: 'Đã đổi mật khẩu. Các máy khác đã bị đăng xuất.' });
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>Đổi mật khẩu</h2>
      <PasswordField
        label="Mật khẩu hiện tại"
        autoComplete="current-password"
        value={cur}
        onChange={(e) => setCur(e.target.value)}
      />
      <PasswordField
        label="Mật khẩu mới"
        autoComplete="new-password"
        hint="Từ 8 ký tự trở lên."
        value={pw}
        onChange={(e) => setPw(e.target.value)}
      />
      <PasswordField
        label="Nhập lại mật khẩu mới"
        autoComplete="new-password"
        value={pw2}
        onChange={(e) => setPw2(e.target.value)}
      />
      {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
      <Button type="submit" variant="primary" busy={busy} writes>
        Đổi mật khẩu
      </Button>
    </form>
  );
}

function ChangePin() {
  const [cur, setCur] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[0-9]{4}$/.test(pin)) return setMsg({ kind: 'error', text: 'PIN gồm đúng 4 chữ số.' });
    if (pin !== pin2) return setMsg({ kind: 'error', text: 'Hai PIN không khớp.' });
    setBusy(true);
    setMsg(null);
    try {
      await api('/api/me/pin', { body: { currentPassword: cur, newPin: pin } });
      setCur('');
      setPin('');
      setPin2('');
      setMsg({ kind: 'success', text: 'Đã đổi PIN.' });
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const digits = (v: string) => v.replace(/\D/g, '');
  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>Đổi PIN</h2>
      <PasswordField
        label="Mật khẩu hiện tại"
        autoComplete="current-password"
        value={cur}
        onChange={(e) => setCur(e.target.value)}
      />
      <PasswordField
        label="PIN mới"
        inputMode="numeric"
        maxLength={4}
        autoComplete="off"
        value={pin}
        onChange={(e) => setPin(digits(e.target.value))}
      />
      <PasswordField
        label="Nhập lại PIN mới"
        inputMode="numeric"
        maxLength={4}
        autoComplete="off"
        value={pin2}
        onChange={(e) => setPin2(digits(e.target.value))}
      />
      {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
      <Button type="submit" variant="primary" busy={busy} writes>
        Đổi PIN
      </Button>
    </form>
  );
}

function LogoutEverywhere() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    try {
      await api('/api/auth/logout-all', { body: {} });
      window.location.assign('/login');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
      setOpen(false);
    }
  };
  return (
    <div className="panel">
      <h2>Đăng xuất mọi thiết bị</h2>
      <p>Dùng khi mất điện thoại hoặc nghi người khác biết mật khẩu.</p>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <Button variant="danger" onClick={() => setOpen(true)} writes>
        Đăng xuất mọi thiết bị
      </Button>
      <Confirm
        open={open}
        title="Đăng xuất mọi thiết bị?"
        confirmLabel="Đăng xuất tất cả"
        danger
        busy={busy}
        onConfirm={() => void run()}
        onCancel={() => setOpen(false)}
      >
        <p>
          Mọi máy đang đăng nhập tài khoản của bạn, kể cả máy này, sẽ bị đăng xuất ngay. Các máy
          cũng mất đăng nhập bằng PIN cho đến khi bạn đăng nhập lại bằng mật khẩu.
        </p>
      </Confirm>
    </div>
  );
}
