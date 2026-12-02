'use client';

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

// ── Connectivity (UI-07, UIUX §1.5 "Mất kết nối") ─────────────────────────────

function subscribeOnline(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="offline-banner" role="alert">
      Mất kết nối mạng. Các nút lưu tạm khóa cho đến khi có mạng lại.
    </div>
  );
}

// ── Buttons ───────────────────────────────────────────────────────────────────

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'link';
  busy?: boolean;
  /** Saves data: disabled while offline. */
  writes?: boolean;
};

export function Button({
  variant = 'secondary',
  busy,
  writes,
  disabled,
  children,
  className,
  ...rest
}: ButtonProps) {
  const online = useOnline();
  const off = writes && !online;
  return (
    <button
      {...rest}
      className={`btn btn-${variant} ${className ?? ''}`}
      disabled={disabled || busy || off}
      aria-busy={busy || undefined}
      title={off ? 'Đang mất kết nối' : rest.title}
    >
      {busy ? <span className="spinner" aria-hidden /> : null}
      {children}
    </button>
  );
}

// ── Form fields ───────────────────────────────────────────────────────────────

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string | null;
  hint?: string;
};

export function Field({ label, error, hint, id, ...rest }: FieldProps) {
  const fid = id ?? `f-${label.replace(/\s+/g, '-')}`;
  return (
    <div className="field">
      <label htmlFor={fid}>{label}</label>
      <input
        id={fid}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-err` : undefined}
        {...rest}
      />
      {hint && !error ? <small className="hint">{hint}</small> : null}
      {error ? (
        <small id={`${fid}-err`} className="field-error">
          {error}
        </small>
      ) : null}
    </div>
  );
}

export function PasswordField(props: Omit<FieldProps, 'type'>) {
  const [show, setShow] = useState(false);
  return (
    <div className="password-field">
      <Field {...props} type={show ? 'text' : 'password'} />
      <button
        type="button"
        className="btn btn-link show-toggle"
        onClick={() => setShow((s) => !s)}
        aria-pressed={show}
      >
        {show ? 'Ẩn' : 'Hiện'}
      </button>
    </div>
  );
}

// ── The four states (UIUX §1.5) ───────────────────────────────────────────────

export function Loading({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="state state-loading" role="status">
      <span className="spinner" aria-hidden /> {label}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state state-error" role="alert">
      <p>{message}</p>
      {onRetry ? <Button onClick={onRetry}>Thử lại</Button> : null}
    </div>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="state state-empty">
      <p>{children}</p>
      {action}
    </div>
  );
}

export function Notice({
  kind,
  children,
}: {
  kind: 'error' | 'success' | 'warning';
  children: ReactNode;
}) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <strong>{kind === 'error' ? 'Lỗi: ' : kind === 'warning' ? 'Lưu ý: ' : 'Xong: '}</strong>
      {children}
    </div>
  );
}

/** Modal confirmation for actions with consequences (UI-06). */
export function Confirm({
  open,
  title,
  children,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="dialog">
        <h2 id="confirm-title">{title}</h2>
        <div className="dialog-body">{children}</div>
        {/* Cancel and confirm on different rows (UIUX §1.2). */}
        <div className="dialog-actions">
          <Button variant={danger ? 'danger' : 'primary'} busy={busy} writes onClick={onConfirm}>
            {confirmLabel}
          </Button>
          <Button variant="link" onClick={onCancel} disabled={busy}>
            Quay lại
          </Button>
        </div>
      </div>
    </div>
  );
}
