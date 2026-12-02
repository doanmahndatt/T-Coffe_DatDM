import { describe, expect, it } from 'vitest';
import { SETTINGS, parseSettingValue, resolveSettings } from './settings';

describe('settings registry (SRS 8.6)', () => {
  it('defaults come from the SRS', () => {
    expect(resolveSettings([])).toEqual({
      cash_variance_threshold: 20_000,
      pending_session_timeout_min: 10,
      qr_display_ttl_min: 15,
      guest_void_window_sec: 60,
    });
  });

  it('stored values override defaults; unknown keys are ignored', () => {
    const r = resolveSettings([
      { key: 'cash_variance_threshold', value: 50_000 },
      { key: 'legacy_key', value: 1 },
    ]);
    expect(r.cash_variance_threshold).toBe(50_000);
    expect(r).not.toHaveProperty('legacy_key');
  });

  it('invalid stored value falls back to the default instead of crashing', () => {
    expect(resolveSettings([{ key: 'qr_display_ttl_min', value: 'x' }]).qr_display_ttl_min).toBe(
      15,
    );
  });

  it('money threshold must be integer VND (INV-01)', () => {
    expect(parseSettingValue('cash_variance_threshold', 20_000.5).ok).toBe(false);
    expect(parseSettingValue('cash_variance_threshold', -1).ok).toBe(false);
    expect(parseSettingValue('cash_variance_threshold', 0).ok).toBe(true);
  });

  it('rejects unknown keys', () => {
    expect(parseSettingValue('nope', 1).ok).toBe(false);
  });

  it('every key has a default that passes its own schema', () => {
    for (const [key, def] of Object.entries(SETTINGS)) {
      expect(parseSettingValue(key, def.default).ok, key).toBe(true);
    }
  });
});
