'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button, ErrorBox, Loading, Notice, PasswordField } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { Me } from '@/lib/types';

const PIN_RE = /^[0-9]{4}$/;

/**
 * S-01 · lần đăng nhập đầu (REQ-ACC-06): change the temporary password (if required) and choose a
 * 4-digit PIN, each typed twice. Nothing else works until this is done (server returns 403).
 */
export default function SetupPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoadError(null);
    api<Me>('/api/auth/me')
      .then((m) => (m.mustSetup ? setMe(m) : window.location.assign('/')))
      .catch((e) => setLoadError(errorMessage(e)));
  };
  useEffect(load, []);

  if (loadError) return <ErrorBox message={loadError} onRetry={load} />;
  if (!me) return <Loading />;
  const needPassword = me.account.mustChangePassword;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (needPassword) {
      if ([...pw].length < 8) errs.pw = 'Mật khẩu cần từ 8 ký tự trở lên.';
      else if (pw !== pw2) errs.pw2 = 'Hai mật khẩu không khớp.';
    }
    if (!PIN_RE.test(pin)) errs.pin = 'PIN gồm đúng 4 chữ số.';
    else if (pin !== pin2) errs.pin2 = 'Hai PIN không khớp.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setServerError(null);
    try {
      await api('/api/auth/setup', { body: needPassword ? { newPassword: pw, pin } : { pin } });
      window.location.assign('/');
    } catch (err) {
      setServerError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <h1>Thiết lập đăng nhập</h1>
      <p>
        Xin chào <strong>{me.account.fullName}</strong>.{' '}
        {needPassword
          ? 'Đặt mật khẩu của riêng bạn và PIN 4 số trước khi bắt đầu.'
          : 'Đặt PIN 4 số mới trước khi bắt đầu.'}
      </p>
      <form onSubmit={submit} noValidate>
        {needPassword ? (
          <>
            <PasswordField
              label="Mật khẩu mới"
              autoComplete="new-password"
              hint="Từ 8 ký tự trở lên, khác mật khẩu tạm."
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              error={errors.pw}
            />
            <PasswordField
              label="Nhập lại mật khẩu mới"
              autoComplete="new-password"
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              error={errors.pw2}
            />
          </>
        ) : null}
        <PasswordField
          label="PIN 4 số"
          inputMode="numeric"
          maxLength={4}
          autoComplete="off"
          hint="Dùng để đăng nhập nhanh trên máy này và mở khóa màn hình."
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          error={errors.pin}
        />
        <PasswordField
          label="Nhập lại PIN"
          inputMode="numeric"
          maxLength={4}
          autoComplete="off"
          value={pin2}
          onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))}
          error={errors.pin2}
        />
        {serverError ? <Notice kind="error">{serverError}</Notice> : null}
        <Button type="submit" variant="primary" className="wide" busy={busy} writes>
          Lưu và tiếp tục
        </Button>
      </form>
    </main>
  );
}
