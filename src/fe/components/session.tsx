'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, errorMessage, onPinRequired, ApiError } from '@/lib/api';
import type { Me } from '@/lib/types';
import { Button, ErrorBox, Loading } from './ui';
import { PinPad } from './pin-pad';

const SessionContext = createContext<{ me: Me; reload: () => Promise<void> } | null>(null);

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession outside <SessionProvider>');
  return ctx;
}

/**
 * Internal screens: loads the current account, sends unauthenticated users to /login and users who
 * still have a temporary password or no PIN to /setup (REQ-ACC-06). Hosts the S-02 PIN lock.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const m = await api<Me>('/api/auth/me');
      if (m.mustSetup) {
        window.location.assign('/setup');
        return;
      }
      setMe(m);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // api() already redirects
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (error) return <ErrorBox message={error} onRetry={() => void reload()} />;
  if (!me) return <Loading />;
  return (
    <SessionContext.Provider value={{ me, reload }}>
      {children}
      <PinLockHost name={me.account.fullName} />
    </SessionContext.Provider>
  );
}

/**
 * S-02 · Khóa PIN. Shown over the current screen when the server answers PIN_REQUIRED (cash and
 * shift screens, SRS 3.3), so whatever was typed stays in place. 5 wrong PINs → password login.
 */
function PinLockHost({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const waiters = useRef<((ok: boolean) => void)[]>([]);

  useEffect(() => {
    onPinRequired(
      () =>
        new Promise<boolean>((resolve) => {
          waiters.current.push(resolve);
          setOpen(true);
        }),
    );
    return () => onPinRequired(null);
  }, []);

  const finish = (ok: boolean) => {
    for (const w of waiters.current.splice(0)) w(ok);
    setOpen(false);
    setError(null);
  };

  const submit = async (pin: string) => {
    setBusy(true);
    setError(null);
    try {
      await api('/api/auth/unlock', { body: { pin }, noRedirect: true });
      finish(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PASSWORD_REQUIRED') {
        window.location.assign('/login?reason=pin');
        return;
      }
      setError(errorMessage(err));
      setAttempt((a) => a + 1);
    } finally {
      setBusy(false);
    }
  };

  const switchAccount = async () => {
    await api('/api/auth/logout', { body: {}, noRedirect: true }).catch(() => {});
    window.location.assign('/login');
  };

  if (!open) return null;
  return (
    <div className="overlay lock" role="dialog" aria-modal="true" aria-labelledby="lock-title">
      <div className="dialog">
        <h2 id="lock-title">Màn hình đã khóa</h2>
        <p>
          Đang đăng nhập: <strong>{name}</strong>
        </p>
        <PinPad onComplete={(p) => void submit(p)} disabled={busy} resetSignal={attempt} />
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
        <Button variant="link" onClick={() => void switchAccount()}>
          Đăng nhập tài khoản khác
        </Button>
      </div>
    </div>
  );
}
