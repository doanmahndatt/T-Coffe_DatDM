import { describe, expect, it } from 'vitest';
import {
  LOCKOUT_DURATION_MS,
  MAX_FAILED_LOGINS,
  PIN_LOCK_IDLE_MS,
  isPinLockRequired,
  isValidPassword,
  isValidPin,
  lockStatus,
  normalizeVnPhone,
  registerFailedLogin,
  registerSuccessfulLogin,
  type LockState,
} from './auth';

const t0 = new Date('2026-12-02T03:00:00Z');
const plus = (ms: number) => new Date(t0.getTime() + ms);

describe('normalizeVnPhone (đăng nhập bằng SĐT, SRS 3.1)', () => {
  it.each([
    ['0912345678', '0912345678'],
    ['091 234 5678', '0912345678'],
    ['091.234.5678', '0912345678'],
    ['+84912345678', '0912345678'],
    ['84912345678', '0912345678'],
    ['(+84) 91-234-5678', '0912345678'],
    ['0398765432', '0398765432'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeVnPhone(input)).toBe(expected);
  });

  it.each([
    '',
    '091234567',
    '09123456789',
    '0212345678',
    'abc0912345678',
    '0912345678x',
    '1912345678',
  ])('rejects %j', (input) => {
    expect(normalizeVnPhone(input)).toBeNull();
  });
});

describe('password and PIN policy (PO 02/12/2026, REQ-ACC-01)', () => {
  it('password needs at least 8 characters', () => {
    expect(isValidPassword('1234567')).toBe(false);
    expect(isValidPassword('12345678')).toBe(true);
    expect(isValidPassword('mật khẩu')).toBe(true); // 8 code points with Vietnamese letters
  });

  it('password is capped to keep hashing cheap', () => {
    expect(isValidPassword('a'.repeat(128))).toBe(true);
    expect(isValidPassword('a'.repeat(129))).toBe(false);
  });

  it('PIN is exactly 4 digits, any digits allowed (no weak-PIN block list)', () => {
    for (const pin of ['0000', '1234', '9999', '0420']) expect(isValidPin(pin)).toBe(true);
    for (const pin of ['123', '12345', '12a4', ' 1234', '١٢٣٤'])
      expect(isValidPin(pin)).toBe(false);
  });
});

describe('lockout after 5 consecutive failures for 15 minutes (REQ-ACC-04)', () => {
  const fresh: LockState = { failedLoginCount: 0, lockedUntil: null };

  it('constants match the SRS', () => {
    expect(MAX_FAILED_LOGINS).toBe(5);
    expect(LOCKOUT_DURATION_MS).toBe(15 * 60_000);
  });

  it('4th failure still allows another attempt and warns that 1 is left', () => {
    let s = fresh;
    for (let i = 0; i < 4; i++) s = registerFailedLogin(s, t0).state;
    const status = lockStatus(s, t0);
    expect(status.locked).toBe(false);
    expect(status.attemptsLeft).toBe(1);
  });

  it('5th failure locks the account for 15 minutes', () => {
    let s = fresh;
    let lockedNow = false;
    for (let i = 0; i < 5; i++) ({ state: s, lockedNow } = registerFailedLogin(s, t0));
    expect(lockedNow).toBe(true);
    expect(s.lockedUntil).toEqual(plus(LOCKOUT_DURATION_MS));
    expect(lockStatus(s, plus(LOCKOUT_DURATION_MS - 1000))).toMatchObject({
      locked: true,
      retryAfterSec: 1,
    });
  });

  it('unlocks after 15 minutes and starts counting from zero again', () => {
    let s = fresh;
    for (let i = 0; i < 5; i++) s = registerFailedLogin(s, t0).state;
    const later = plus(LOCKOUT_DURATION_MS);
    expect(lockStatus(s, later).locked).toBe(false);
    expect(lockStatus(s, later).attemptsLeft).toBe(5);
    const after = registerFailedLogin(s, later);
    expect(after.state.failedLoginCount).toBe(1);
    expect(after.lockedNow).toBe(false);
  });

  it('a failure while still locked does not extend the lock', () => {
    let s = fresh;
    for (let i = 0; i < 5; i++) s = registerFailedLogin(s, t0).state;
    const again = registerFailedLogin(s, plus(60_000));
    expect(again.state).toEqual(s);
    expect(again.lockedNow).toBe(false);
  });

  it('success resets the counter (failures must be consecutive)', () => {
    let s = fresh;
    for (let i = 0; i < 4; i++) s = registerFailedLogin(s, t0).state;
    s = registerSuccessfulLogin();
    expect(s).toEqual(fresh);
    s = registerFailedLogin(s, t0).state;
    expect(lockStatus(s, t0).attemptsLeft).toBe(4);
  });
});

describe('PIN lock after 15 minutes idle (SRS 3.3)', () => {
  it('is required only after strictly more than 15 minutes', () => {
    expect(PIN_LOCK_IDLE_MS).toBe(15 * 60_000);
    expect(isPinLockRequired(t0, plus(PIN_LOCK_IDLE_MS))).toBe(false);
    expect(isPinLockRequired(t0, plus(PIN_LOCK_IDLE_MS + 1))).toBe(true);
  });
});
