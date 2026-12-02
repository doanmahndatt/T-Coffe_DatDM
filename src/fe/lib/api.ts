'use client';

/**
 * Browser-side API client. Turns server errors into Vietnamese messages for the UI (UIUX §1.5)
 * and handles the cross-cutting cases: 401 → login, setup required → /setup, PIN lock → S-02.
 */

export interface ApiErrorBody {
  code: string;
  message: string;
  field?: string;
  attemptsLeft?: number;
  retryAfterSec?: number;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }
  get code() {
    return this.body.code;
  }
}

const NETWORK_ERROR: ApiErrorBody = {
  code: 'NETWORK',
  message: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
};

/** crypto.randomUUID needs a secure context; plain-http LAN testing falls back to getRandomValues. */
export function newKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

type PinLockListener = () => Promise<boolean>;
let pinLockListener: PinLockListener | null = null;
/** The PIN lock host registers here; it resolves true once the user unlocked. */
export function onPinRequired(listener: PinLockListener | null) {
  pinLockListener = listener;
}

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT';
  body?: unknown;
  /** Business mutations send one key per user action; reuse it when retrying the same action (INV-08). */
  idempotencyKey?: string;
  /** Do not redirect on 401 (the login screen itself). */
  noRedirect?: boolean;
}

export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, NETWORK_ERROR);
  }
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (res.ok) return data as T;

  const err = new ApiError(
    res.status,
    (data as { error?: ApiErrorBody } | null)?.error ?? {
      code: 'INTERNAL',
      message: 'Có lỗi xảy ra, vui lòng thử lại.',
    },
  );
  if (typeof window !== 'undefined' && !opts.noRedirect) {
    if (
      err.status === 401 &&
      err.code !== 'INVALID_CREDENTIALS' &&
      err.code !== 'DEVICE_NOT_TRUSTED'
    ) {
      window.location.assign('/login');
    } else if (err.code === 'CREDENTIALS_CHANGE_REQUIRED') {
      window.location.assign('/setup');
    } else if (err.code === 'PIN_REQUIRED' && pinLockListener) {
      // S-02: overlay the PIN pad over the current screen, then retry — typed data stays (UIUX S-02).
      if (await pinLockListener()) return api<T>(path, opts);
    }
  }
  throw err;
}

export function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.body.message : 'Có lỗi xảy ra, vui lòng thử lại.';
}
