'use client';

import { useCallback, useState, type InputHTMLAttributes } from 'react';
import { api, errorMessage, newKey, type ApiOptions } from '@/lib/api';
import { groupDigits } from '@/lib/money';
import { useOnline } from './ui';

/**
 * Availability switch (REQ-PRD-06): one tap, label in words next to the colour (UI-04),
 * 48 px touch target.
 */
export function AvailabilitySwitch({
  checked,
  onChange,
  busy,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  busy?: boolean;
  /** What is being switched, for screen readers ("Cà phê sữa size L"). */
  label: string;
}) {
  const online = useOnline();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${label}: ${checked ? 'còn hàng' : 'hết hàng'}`}
      className={`switch ${checked ? 'on' : 'off'}`}
      disabled={busy || !online}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-track" aria-hidden>
        <span className="switch-thumb" />
      </span>
      <span className="switch-text">{checked ? 'Còn hàng' : 'Hết hàng'}</span>
    </button>
  );
}

/** Price box: numeric keypad, grouped digits while typing, integer VND only (INV-01). */
export function MoneyInput({
  value,
  onChange,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <span className="money-input">
      <input
        {...rest}
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(groupDigits(e.target.value))}
      />
      <span aria-hidden>đ</span>
    </span>
  );
}

/**
 * One write action: busy flag, Vietnamese error, and one Idempotency-Key per call (INV-08).
 * Returns the result, or undefined when it failed (the error is in `error`).
 */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(path: string, opts: Omit<ApiOptions, 'idempotencyKey'>): Promise<T | undefined> => {
      setBusy(true);
      setError(null);
      try {
        return await api<T>(path, { ...opts, idempotencyKey: newKey() });
      } catch (err) {
        setError(errorMessage(err));
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [],
  );
  return { busy, error, setError, run };
}

/**
 * UIUX O-04: shrink the photo in the browser before upload (phones take 4–12 MB photos;
 * shop Wi-Fi is slow). The server resizes again and strips metadata, so this is only for speed.
 */
export async function shrinkImage(file: File, maxEdge = 1600): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('not-image');
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    return blob ?? file;
  } catch {
    // HEIC on browsers without decoding support: send the original, the server converts it.
    return file;
  }
}

export async function uploadImage(file: File): Promise<{ key: string; url: string }> {
  const body = await shrinkImage(file);
  if (body.size > 10 * 1024 * 1024) throw new Error('Ảnh quá lớn (tối đa 10 MB).');
  let res: Response;
  try {
    res = await fetch('/api/catalog/images', {
      method: 'POST',
      headers: { 'Content-Type': body.type || 'image/jpeg' },
      body,
      credentials: 'same-origin',
    });
  } catch {
    throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  const data = (await res.json().catch(() => null)) as {
    key?: string;
    url?: string;
    error?: { message: string };
  } | null;
  if (!res.ok || !data?.key || !data.url)
    throw new Error(data?.error?.message ?? 'Không tải được ảnh, vui lòng thử lại.');
  return { key: data.key, url: data.url };
}

/** Moves one item in a list; used by the ▲▼ reorder buttons (touch-friendly drag substitute). */
export function moved<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const j = index + delta;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[index], next[j]] = [next[j]!, next[index]!];
  return next;
}

export const CATALOG_TABS = [
  { href: '/owner/menu/products', label: 'Món' },
  { href: '/owner/menu/categories', label: 'Danh mục' },
  { href: '/owner/menu/option-groups', label: 'Tùy chọn' },
];
