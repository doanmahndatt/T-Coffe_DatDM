/**
 * Pure rules for internal (OWNER/STAFF) authentication — SRS v1.3 §3.3, REQ-ACC-01…07.
 * No DB, no clock: callers pass `now`.
 */

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60_000;
export const PIN_LOCK_IDLE_MS = 15 * 60_000;
/** Wrong PIN on the lock screen this many times → full password required (SRS 3.3). */
export const MAX_PIN_UNLOCK_FAILURES = 5;
export const MIN_PASSWORD_LENGTH = 8;
/** Upper bound so a huge "password" cannot make Argon2 burn CPU. */
export const MAX_PASSWORD_LENGTH = 128;

/** Vietnamese mobile numbers: 10 digits, prefixes 03/05/07/08/09. Returns the 0xxxxxxxxx form. */
export function normalizeVnPhone(input: string): string | null {
  const compact = input.replace(/[\s.\-()]/g, '');
  let digits: string;
  if (/^\+84\d+$/.test(compact)) digits = '0' + compact.slice(3);
  else if (/^84\d{9}$/.test(compact)) digits = '0' + compact.slice(2);
  else digits = compact;
  return /^0[35789]\d{8}$/.test(digits) ? digits : null;
}

export function isValidPassword(password: string): boolean {
  const length = [...password].length;
  return length >= MIN_PASSWORD_LENGTH && length <= MAX_PASSWORD_LENGTH;
}

/** PO 02/12/2026: exactly 4 digits chosen by the user; weak PINs are allowed. */
export function isValidPin(pin: string): boolean {
  return /^[0-9]{4}$/.test(pin);
}

export interface LockState {
  failedLoginCount: number;
  lockedUntil: Date | null;
}

export interface LockStatus {
  locked: boolean;
  /** Seconds until the lock ends (0 when not locked). */
  retryAfterSec: number;
  /** Failures still allowed before the account locks (S-01 warns at 1). */
  attemptsLeft: number;
}

function isLockActive(state: LockState, now: Date): boolean {
  return state.lockedUntil !== null && state.lockedUntil.getTime() > now.getTime();
}

export function lockStatus(state: LockState, now: Date): LockStatus {
  if (isLockActive(state, now)) {
    const ms = state.lockedUntil!.getTime() - now.getTime();
    return { locked: true, retryAfterSec: Math.ceil(ms / 1000), attemptsLeft: 0 };
  }
  // An expired lock means the counter starts over.
  const count = state.lockedUntil === null ? state.failedLoginCount : 0;
  return { locked: false, retryAfterSec: 0, attemptsLeft: MAX_FAILED_LOGINS - count };
}

/** Wrong password or wrong PIN — both count toward the same lockout (SRS 3.3). */
export function registerFailedLogin(
  state: LockState,
  now: Date,
): { state: LockState; lockedNow: boolean } {
  if (isLockActive(state, now)) return { state, lockedNow: false };
  const previous = state.lockedUntil === null ? state.failedLoginCount : 0;
  const failedLoginCount = previous + 1;
  if (failedLoginCount >= MAX_FAILED_LOGINS) {
    return {
      state: { failedLoginCount, lockedUntil: new Date(now.getTime() + LOCKOUT_DURATION_MS) },
      lockedNow: true,
    };
  }
  return { state: { failedLoginCount, lockedUntil: null }, lockedNow: false };
}

export function registerSuccessfulLogin(): LockState {
  return { failedLoginCount: 0, lockedUntil: null };
}

export function isPinLockRequired(lastActivityAt: Date, now: Date): boolean {
  return now.getTime() - lastActivityAt.getTime() > PIN_LOCK_IDLE_MS;
}
