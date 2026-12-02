import { z } from 'zod';

/**
 * SRS v1.3 §8.6 `settings(key, value JSONB)`. Values not stored in the DB use these defaults.
 * `sound_config` arrives with the bar screen (Sprint 4).
 */
export const SETTINGS = {
  /** REQ-SHF-08, D-15: |variance| ≥ threshold needs a reason. Integer VND (INV-01). */
  cash_variance_threshold: { schema: z.number().int().min(0), default: 20_000 },
  /** REQ-TBL-14: PENDING session auto-closes after this many minutes. */
  pending_session_timeout_min: { schema: z.number().int().min(1).max(120), default: 10 },
  /** REQ-PAY-06: QR countdown. */
  qr_display_ttl_min: { schema: z.number().int().min(1).max(60), default: 15 },
  /** REQ-ORD-09: guest self-void window. */
  guest_void_window_sec: { schema: z.number().int().min(0).max(600), default: 60 },
} as const;

export type SettingKey = keyof typeof SETTINGS;
/** Every Sprint 1 setting is an integer; widen this type when a non-numeric key (sound_config) arrives. */
export type Settings = Record<SettingKey, number>;

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTINGS, key);
}

export function parseSettingValue(
  key: string,
  value: unknown,
): { ok: true; key: SettingKey; value: number } | { ok: false; error: string } {
  if (!isSettingKey(key)) return { ok: false, error: `Unknown setting ${key}` };
  const parsed = SETTINGS[key].schema.safeParse(value);
  return parsed.success
    ? { ok: true, key, value: parsed.data }
    : { ok: false, error: parsed.error.message };
}

export function resolveSettings(rows: { key: string; value: unknown }[]): Settings {
  const result = Object.fromEntries(
    Object.entries(SETTINGS).map(([k, d]) => [k, d.default]),
  ) as Settings;
  for (const row of rows) {
    const parsed = parseSettingValue(row.key, row.value);
    if (parsed.ok) result[parsed.key] = parsed.value;
  }
  return result;
}
