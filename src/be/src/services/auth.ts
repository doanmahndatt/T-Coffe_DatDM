import { and, eq, gt, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { schema } from '@tcoffee/db';
import {
  MAX_PIN_UNLOCK_FAILURES,
  isPinLockRequired,
  isValidPassword,
  isValidPin,
  lockStatus,
  normalizeVnPhone,
  registerFailedLogin,
  registerSuccessfulLogin,
} from '../domain/auth';
import { hashSecret, verifyAgainstDummy, verifySecret } from '../infra/password';
import {
  DEVICE_TTL_MS,
  SESSION_TTL_MS,
  hashToken,
  newOpaqueToken,
  type SessionClaims,
} from '../infra/session-token';
import { publicAccount, type PublicAccount } from './accounts';
import { SYSTEM_ACTOR, writeAudit, type Actor } from './audit';
import type { Ctx, Tx } from './context';
import { AppError } from './errors';

type AccountRow = typeof schema.accounts.$inferSelect;

export const accountActor = (id: string): Actor => ({ type: 'ACCOUNT', id });

/** User must change the temporary password and/or set a PIN before working (REQ-ACC-06). */
export function needsCredentialSetup(
  a: Pick<AccountRow, 'mustChangePassword' | 'pinHash'>,
): boolean {
  return a.mustChangePassword || a.pinHash === null;
}

function newSession(a: AccountRow, now: Date): SessionClaims {
  return {
    sub: a.id,
    role: a.role,
    tv: a.tokenVersion,
    mcp: needsCredentialSetup(a),
    sid: randomUUID(),
    la: now.getTime(),
    exp: now.getTime() + SESSION_TTL_MS,
  };
}

export interface LoginResult {
  account: PublicAccount;
  session: SessionClaims;
  /** Trusted-device token to keep in the httpOnly cookie (new or the one sent). */
  deviceToken: string;
}

type Attempt = { ok: true; result: LoginResult } | { ok: false; error: AppError };

type Secret = 'PASSWORD' | 'PIN';

/** UIUX S-01: never say whether the phone exists — only "SĐT hoặc mật khẩu không đúng". */
function invalidCredentials(kind: Secret, attemptsLeft?: number): AppError {
  const base = kind === 'PIN' ? 'PIN không đúng.' : 'Số điện thoại hoặc mật khẩu không đúng.';
  return new AppError(
    'INVALID_CREDENTIALS',
    attemptsLeft === 1 ? `${base} Sai thêm 1 lần nữa tài khoản sẽ bị khóa 15 phút.` : base,
    attemptsLeft !== undefined ? { attemptsLeft } : {},
  );
}

function lockedError(retryAfterSec: number): AppError {
  return new AppError(
    'ACCOUNT_LOCKED',
    `Tài khoản tạm khóa do nhập sai nhiều lần. Thử lại sau ${Math.ceil(retryAfterSec / 60)} phút.`,
    { retryAfterSec },
  );
}

/** Wrong password/PIN: bump the shared counter (REQ-ACC-04), commit it, then report. */
async function recordFailure(tx: Tx, ctx: Ctx, a: AccountRow, kind: Secret): Promise<AppError> {
  const { state, lockedNow } = registerFailedLogin(a, ctx.now);
  await tx
    .update(schema.accounts)
    .set({ failedLoginCount: state.failedLoginCount, lockedUntil: state.lockedUntil })
    .where(eq(schema.accounts.id, a.id));
  if (lockedNow) {
    await writeAudit(
      tx,
      SYSTEM_ACTOR,
      {
        action: 'ACCOUNT_LOCKED',
        entityType: 'account',
        entityId: a.id,
        after: { lockedUntil: state.lockedUntil },
      },
      ctx.now,
    );
    return lockedError(lockStatus(state, ctx.now).retryAfterSec);
  }
  return invalidCredentials(kind, lockStatus(state, ctx.now).attemptsLeft);
}

async function recordSuccess(
  tx: Tx,
  ctx: Ctx,
  a: AccountRow,
  method: 'PASSWORD' | 'PIN',
  deviceToken: string,
) {
  const [after] = await tx
    .update(schema.accounts)
    .set({ ...registerSuccessfulLogin(), lastLoginAt: ctx.now })
    .where(eq(schema.accounts.id, a.id))
    .returning();
  // Remember this browser for PIN login (REQ-ACC-06). Bound to the current token_version.
  await tx
    .insert(schema.trustedDevices)
    .values({
      accountId: a.id,
      tokenHash: hashToken(deviceToken),
      tokenVersion: a.tokenVersion,
      createdAt: ctx.now,
      lastUsedAt: ctx.now,
      expiresAt: new Date(ctx.now.getTime() + DEVICE_TTL_MS),
    })
    .onConflictDoUpdate({
      target: [schema.trustedDevices.tokenHash, schema.trustedDevices.accountId],
      set: {
        tokenVersion: a.tokenVersion,
        lastUsedAt: ctx.now,
        expiresAt: new Date(ctx.now.getTime() + DEVICE_TTL_MS),
        revokedAt: null,
      },
    });
  await writeAudit(
    tx,
    accountActor(a.id),
    { action: 'AUTH_LOGIN', entityType: 'account', entityId: a.id, after: { method } },
    ctx.now,
  );
  return after!;
}

async function finish(attempt: Attempt): Promise<LoginResult> {
  if (!attempt.ok) throw attempt.error;
  return attempt.result;
}

/** S-01 cách 1: phone + password, any device. */
export async function loginWithPassword(
  ctx: Ctx,
  input: { phone: string; password: string; deviceToken: string | null },
): Promise<LoginResult> {
  const phone = normalizeVnPhone(input.phone);
  if (!phone) {
    await verifyAgainstDummy(input.password);
    throw invalidCredentials('PASSWORD');
  }
  const attempt = await ctx.db.transaction(async (tx): Promise<Attempt> => {
    const [a] = await tx
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.phone, phone))
      .for('update');
    if (!a || !a.isActive) {
      await verifyAgainstDummy(input.password);
      return { ok: false, error: invalidCredentials('PASSWORD') };
    }
    const status = lockStatus(a, ctx.now);
    if (status.locked) return { ok: false, error: lockedError(status.retryAfterSec) };
    if (!(await verifySecret(a.passwordHash, input.password))) {
      return { ok: false, error: await recordFailure(tx, ctx, a, 'PASSWORD') };
    }
    const deviceToken = input.deviceToken ?? newOpaqueToken();
    const after = await recordSuccess(tx, ctx, a, 'PASSWORD', deviceToken);
    return {
      ok: true,
      result: { account: publicAccount(after), session: newSession(after, ctx.now), deviceToken },
    };
  });
  return finish(attempt);
}

/** Valid trusted-device rows for this browser, joined with accounts that can use PIN now. */
async function trustedAccountsQuery(
  tx: Pick<Tx, 'select'>,
  deviceToken: string,
  now: Date,
  accountId?: string,
) {
  const conditions = [
    eq(schema.trustedDevices.tokenHash, hashToken(deviceToken)),
    isNull(schema.trustedDevices.revokedAt),
    gt(schema.trustedDevices.expiresAt, now),
    eq(schema.trustedDevices.tokenVersion, schema.accounts.tokenVersion),
    eq(schema.accounts.isActive, true),
    eq(schema.accounts.mustChangePassword, false),
  ];
  if (accountId) conditions.push(eq(schema.accounts.id, accountId));
  return tx
    .select({ account: schema.accounts, deviceId: schema.trustedDevices.id })
    .from(schema.trustedDevices)
    .innerJoin(schema.accounts, eq(schema.accounts.id, schema.trustedDevices.accountId))
    .where(and(...conditions));
}

/** S-01 cách 2: names remembered on this device (only accounts that can log in with PIN here). */
export async function listDeviceAccounts(ctx: Ctx, deviceToken: string | null) {
  if (!deviceToken) return [];
  const rows = await trustedAccountsQuery(ctx.db, deviceToken, ctx.now);
  return rows
    .filter((r) => r.account.pinHash !== null)
    .map((r) => ({ id: r.account.id, fullName: r.account.fullName }));
}

/** S-01 cách 2 / AC-38: PIN login, only on a trusted device. Wrong PINs share the lockout counter. */
export async function loginWithPin(
  ctx: Ctx,
  input: { deviceToken: string | null; accountId: string; pin: string },
): Promise<LoginResult> {
  const notTrusted = new AppError(
    'DEVICE_NOT_TRUSTED',
    'Máy này chưa được dùng để đăng nhập bằng mật khẩu. Vui lòng đăng nhập bằng số điện thoại và mật khẩu.',
  );
  if (!input.deviceToken) throw notTrusted;
  const deviceToken = input.deviceToken;
  const attempt = await ctx.db.transaction(async (tx): Promise<Attempt> => {
    const [row] = await trustedAccountsQuery(tx, deviceToken, ctx.now, input.accountId);
    if (!row || row.account.pinHash === null) return { ok: false, error: notTrusted };
    const [a] = await tx
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, row.account.id))
      .for('update');
    const status = lockStatus(a!, ctx.now);
    if (status.locked) return { ok: false, error: lockedError(status.retryAfterSec) };
    if (!isValidPin(input.pin) || !(await verifySecret(a!.pinHash!, input.pin))) {
      return { ok: false, error: await recordFailure(tx, ctx, a!, 'PIN') };
    }
    const after = await recordSuccess(tx, ctx, a!, 'PIN', deviceToken);
    return {
      ok: true,
      result: { account: publicAccount(after), session: newSession(after, ctx.now), deviceToken },
    };
  });
  return finish(attempt);
}

/**
 * Every authenticated request: the account must still be active and on the same token_version
 * (REQ-ACC-03, AC-27). Role is read from the DB, never trusted from the token.
 */
export async function authenticate(ctx: Ctx, claims: SessionClaims): Promise<AccountRow> {
  const [a] = await ctx.db.select().from(schema.accounts).where(eq(schema.accounts.id, claims.sub));
  if (!a || !a.isActive || a.tokenVersion !== claims.tv) {
    throw new AppError(
      'UNAUTHENTICATED',
      'Phiên đăng nhập đã hết hiệu lực, vui lòng đăng nhập lại.',
    );
  }
  return a;
}

/** First login (or after OWNER reset): new password if required, and the user's own PIN. */
export async function completeCredentialSetup(
  ctx: Ctx,
  accountId: string,
  input: { newPassword?: string; pin: string },
): Promise<{ account: PublicAccount; session: SessionClaims }> {
  return ctx.db.transaction(async (tx) => {
    const [a] = await tx
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId))
      .for('update');
    if (!a)
      throw new AppError(
        'UNAUTHENTICATED',
        'Phiên đăng nhập đã hết hiệu lực, vui lòng đăng nhập lại.',
      );
    if (!needsCredentialSetup(a))
      throw new AppError('FORBIDDEN', 'Tài khoản đã thiết lập mật khẩu và PIN.');
    const patch: Partial<typeof schema.accounts.$inferInsert> = { updatedAt: ctx.now };
    if (a.mustChangePassword) {
      if (!input.newPassword || !isValidPassword(input.newPassword)) {
        throw new AppError('VALIDATION', 'Mật khẩu mới cần từ 8 ký tự trở lên.', {
          field: 'newPassword',
        });
      }
      if (await verifySecret(a.passwordHash, input.newPassword)) {
        throw new AppError('VALIDATION', 'Mật khẩu mới phải khác mật khẩu tạm.', {
          field: 'newPassword',
        });
      }
      patch.passwordHash = await hashSecret(input.newPassword);
      patch.mustChangePassword = false;
    }
    if (!isValidPin(input.pin))
      throw new AppError('VALIDATION', 'PIN gồm đúng 4 chữ số.', { field: 'pin' });
    patch.pinHash = await hashSecret(input.pin);
    const [after] = await tx
      .update(schema.accounts)
      .set(patch)
      .where(eq(schema.accounts.id, a.id))
      .returning();
    await writeAudit(
      tx,
      accountActor(a.id),
      {
        action: 'ACCOUNT_CREDENTIALS_SETUP',
        entityType: 'account',
        entityId: a.id,
        after: { passwordChanged: a.mustChangePassword, pinSet: true },
      },
      ctx.now,
    );
    return { account: publicAccount(after!), session: newSession(after!, ctx.now) };
  });
}

/** Self-service password change. Ends every other login (token_version + 1) and returns a fresh session. */
export async function changeOwnPassword(
  ctx: Ctx,
  accountId: string,
  input: { currentPassword: string; newPassword: string },
) {
  return ctx.db.transaction(async (tx) => {
    const [a] = await tx
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId))
      .for('update');
    if (!a)
      throw new AppError(
        'UNAUTHENTICATED',
        'Phiên đăng nhập đã hết hiệu lực, vui lòng đăng nhập lại.',
      );
    if (!(await verifySecret(a.passwordHash, input.currentPassword))) {
      throw new AppError('VALIDATION', 'Mật khẩu hiện tại không đúng.', {
        field: 'currentPassword',
      });
    }
    if (!isValidPassword(input.newPassword)) {
      throw new AppError('VALIDATION', 'Mật khẩu mới cần từ 8 ký tự trở lên.', {
        field: 'newPassword',
      });
    }
    await tx
      .update(schema.trustedDevices)
      .set({ revokedAt: ctx.now })
      .where(
        and(eq(schema.trustedDevices.accountId, a.id), isNull(schema.trustedDevices.revokedAt)),
      );
    const [after] = await tx
      .update(schema.accounts)
      .set({
        passwordHash: await hashSecret(input.newPassword),
        tokenVersion: a.tokenVersion + 1,
        updatedAt: ctx.now,
      })
      .where(eq(schema.accounts.id, a.id))
      .returning();
    await writeAudit(
      tx,
      accountActor(a.id),
      { action: 'ACCOUNT_PASSWORD_CHANGE', entityType: 'account', entityId: a.id },
      ctx.now,
    );
    return { account: publicAccount(after!), session: newSession(after!, ctx.now) };
  });
}

/** Self-service PIN change, confirmed with the current password. */
export async function changeOwnPin(
  ctx: Ctx,
  accountId: string,
  input: { currentPassword: string; newPin: string },
) {
  return ctx.db.transaction(async (tx) => {
    const [a] = await tx
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId))
      .for('update');
    if (!a)
      throw new AppError(
        'UNAUTHENTICATED',
        'Phiên đăng nhập đã hết hiệu lực, vui lòng đăng nhập lại.',
      );
    if (!(await verifySecret(a.passwordHash, input.currentPassword))) {
      throw new AppError('VALIDATION', 'Mật khẩu hiện tại không đúng.', {
        field: 'currentPassword',
      });
    }
    if (!isValidPin(input.newPin))
      throw new AppError('VALIDATION', 'PIN gồm đúng 4 chữ số.', { field: 'newPin' });
    const [after] = await tx
      .update(schema.accounts)
      .set({ pinHash: await hashSecret(input.newPin), updatedAt: ctx.now })
      .where(eq(schema.accounts.id, a.id))
      .returning();
    await writeAudit(
      tx,
      accountActor(a.id),
      { action: 'ACCOUNT_PIN_CHANGE', entityType: 'account', entityId: a.id },
      ctx.now,
    );
    return publicAccount(after!);
  });
}

/** Failure counts per login session for the PIN lock screen. One process (SRS 10.2) → memory is enough. */
export class PinUnlockFailures {
  private readonly counts = new Map<string, { n: number; expiresAt: number }>();

  add(sid: string, expiresAt: number): number {
    const n = (this.counts.get(sid)?.n ?? 0) + 1;
    this.counts.set(sid, { n, expiresAt });
    return n;
  }

  clear(sid: string): void {
    this.counts.delete(sid);
  }

  sweep(nowMs: number): void {
    for (const [sid, v] of this.counts) if (v.expiresAt <= nowMs) this.counts.delete(sid);
  }
}

/** PIN lock is enforced on the server for guarded endpoints (cash, shift — SRS 3.3). */
export function assertNotPinLocked(claims: SessionClaims, now: Date): void {
  if (isPinLockRequired(new Date(claims.la), now)) {
    throw new AppError('PIN_REQUIRED', 'Đã lâu không thao tác. Nhập PIN để tiếp tục.');
  }
}

/** S-02: unlock with PIN. 5 wrong PINs → this login ends and the full password is required. */
export async function unlockWithPin(
  ctx: Ctx,
  account: AccountRow,
  claims: SessionClaims,
  pin: string,
  failures: PinUnlockFailures,
): Promise<SessionClaims> {
  if (account.pinHash && isValidPin(pin) && (await verifySecret(account.pinHash, pin))) {
    failures.clear(claims.sid);
    return { ...claims, la: ctx.now.getTime() };
  }
  const n = failures.add(claims.sid, claims.exp);
  if (n >= MAX_PIN_UNLOCK_FAILURES) {
    failures.clear(claims.sid);
    throw new AppError('PASSWORD_REQUIRED', 'Sai PIN 5 lần. Vui lòng đăng nhập lại bằng mật khẩu.');
  }
  throw new AppError('VALIDATION', `PIN không đúng. Còn ${MAX_PIN_UNLOCK_FAILURES - n} lần thử.`, {
    field: 'pin',
    attemptsLeft: MAX_PIN_UNLOCK_FAILURES - n,
  });
}

/** Records the end of one login in the audit log (the cookie itself is cleared by the route). */
export async function recordLogout(ctx: Ctx, accountId: string): Promise<void> {
  await ctx.db.transaction((tx) =>
    writeAudit(
      tx,
      accountActor(accountId),
      { action: 'AUTH_LOGOUT', entityType: 'account', entityId: accountId },
      ctx.now,
    ),
  );
}
