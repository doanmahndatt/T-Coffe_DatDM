import { and, asc, eq, isNull } from 'drizzle-orm';
import { schema } from '@tcoffee/db';
import { isValidPassword, normalizeVnPhone } from '../domain/auth';
import type { AccountRole } from '../domain/rbac';
import { hashSecret } from '../infra/password';
import { writeAudit, type Actor } from './audit';
import type { Ctx, Executor, Tx } from './context';
import { AppError } from './errors';

type AccountRow = typeof schema.accounts.$inferSelect;

/** What goes into audit JSON and API responses — never hashes (REQ-ACC-02). */
export function publicAccount(a: AccountRow) {
  return {
    id: a.id,
    phone: a.phone,
    fullName: a.fullName,
    role: a.role,
    isActive: a.isActive,
    hasPin: a.pinHash !== null,
    mustChangePassword: a.mustChangePassword,
    lastLoginAt: a.lastLoginAt,
  };
}
export type PublicAccount = ReturnType<typeof publicAccount>;

const snapshot = (a: AccountRow) => ({
  phone: a.phone,
  fullName: a.fullName,
  role: a.role,
  isActive: a.isActive,
});

export async function listAccounts(db: Executor): Promise<PublicAccount[]> {
  const rows = await db.select().from(schema.accounts).orderBy(asc(schema.accounts.createdAt));
  return rows.map(publicAccount);
}

export async function getAccount(db: Executor, id: string): Promise<PublicAccount> {
  const [row] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, id));
  if (!row) throw new AppError('NOT_FOUND', 'Không tìm thấy tài khoản.');
  return publicAccount(row);
}

async function lockAccount(tx: Tx, id: string): Promise<AccountRow> {
  const [row] = await tx
    .select()
    .from(schema.accounts)
    .where(eq(schema.accounts.id, id))
    .for('update');
  if (!row) throw new AppError('NOT_FOUND', 'Không tìm thấy tài khoản.');
  return row;
}

/** REQ-ACC-07 / AC-39: the last active OWNER can never be deactivated or demoted. */
async function assertNotLastOwner(tx: Tx, target: AccountRow): Promise<void> {
  if (target.role !== 'OWNER' || !target.isActive) return;
  const owners = await tx
    .select({ id: schema.accounts.id })
    .from(schema.accounts)
    .where(and(eq(schema.accounts.role, 'OWNER'), eq(schema.accounts.isActive, true)))
    .for('update');
  if (owners.length <= 1) {
    throw new AppError(
      'LAST_OWNER',
      'Đây là chủ quán cuối cùng đang hoạt động, không thể vô hiệu hoặc đổi vai trò.',
    );
  }
}

function normalizePhoneOrThrow(phone: string): string {
  const normalized = normalizeVnPhone(phone);
  if (!normalized)
    throw new AppError('VALIDATION', 'Số điện thoại không hợp lệ.', { field: 'phone' });
  return normalized;
}

function assertPassword(password: string, field = 'password'): void {
  if (!isValidPassword(password)) {
    throw new AppError('VALIDATION', 'Mật khẩu cần từ 8 ký tự trở lên.', { field });
  }
}

async function assertPhoneFree(tx: Tx, phone: string, exceptId?: string): Promise<void> {
  const [row] = await tx
    .select({ id: schema.accounts.id })
    .from(schema.accounts)
    .where(eq(schema.accounts.phone, phone));
  if (row && row.id !== exceptId) {
    throw new AppError('PHONE_TAKEN', 'Số điện thoại này đã có tài khoản.', { field: 'phone' });
  }
}

/** Revoke every login of an account: sessions (token_version) and trusted devices (REQ-ACC-03). */
async function revokeAllLogins(tx: Tx, account: AccountRow, now: Date) {
  await tx
    .update(schema.trustedDevices)
    .set({ revokedAt: now })
    .where(
      and(eq(schema.trustedDevices.accountId, account.id), isNull(schema.trustedDevices.revokedAt)),
    );
  return account.tokenVersion + 1;
}

export interface CreateAccountInput {
  phone: string;
  fullName: string;
  role: AccountRole;
  temporaryPassword: string;
}

/** REQ-ACC-01: OWNER creates an account with a temporary password; the user sets password + PIN at first login. */
export async function createAccount(tx: Tx, ctx: Ctx, actor: Actor, input: CreateAccountInput) {
  const phone = normalizePhoneOrThrow(input.phone);
  const fullName = input.fullName.trim();
  if (!fullName)
    throw new AppError('VALIDATION', 'Họ tên không được để trống.', { field: 'fullName' });
  assertPassword(input.temporaryPassword, 'temporaryPassword');
  await assertPhoneFree(tx, phone);
  const [row] = await tx
    .insert(schema.accounts)
    .values({
      phone,
      fullName,
      role: input.role,
      passwordHash: await hashSecret(input.temporaryPassword),
      mustChangePassword: true,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    })
    .returning();
  await writeAudit(
    tx,
    actor,
    { action: 'ACCOUNT_CREATE', entityType: 'account', entityId: row!.id, after: snapshot(row!) },
    ctx.now,
  );
  return publicAccount(row!);
}

export interface UpdateAccountInput {
  phone?: string;
  fullName?: string;
  role?: AccountRole;
}

export async function updateAccount(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  input: UpdateAccountInput,
) {
  const before = await lockAccount(tx, id);
  const patch: Partial<typeof schema.accounts.$inferInsert> = {};
  if (input.phone !== undefined) {
    patch.phone = normalizePhoneOrThrow(input.phone);
    await assertPhoneFree(tx, patch.phone, id);
  }
  if (input.fullName !== undefined) {
    patch.fullName = input.fullName.trim();
    if (!patch.fullName)
      throw new AppError('VALIDATION', 'Họ tên không được để trống.', { field: 'fullName' });
  }
  if (input.role !== undefined && input.role !== before.role) {
    if (input.role !== 'OWNER') await assertNotLastOwner(tx, before);
    patch.role = input.role;
    // Permissions are read from the DB on every request; bumping the version also
    // refreshes the role shown in every open session.
    patch.tokenVersion = before.tokenVersion + 1;
  }
  if (Object.keys(patch).length === 0) return publicAccount(before);
  const [after] = await tx
    .update(schema.accounts)
    .set({ ...patch, updatedAt: ctx.now })
    .where(eq(schema.accounts.id, id))
    .returning();
  await writeAudit(
    tx,
    actor,
    {
      action: 'ACCOUNT_UPDATE',
      entityType: 'account',
      entityId: id,
      before: snapshot(before),
      after: snapshot(after!),
    },
    ctx.now,
  );
  return publicAccount(after!);
}

/** REQ-ACC-03 / AC-27: deactivation revokes every session immediately; history keeps the name. */
export async function setAccountActive(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  isActive: boolean,
) {
  const before = await lockAccount(tx, id);
  if (before.isActive === isActive) return publicAccount(before);
  const patch: Partial<typeof schema.accounts.$inferInsert> = { isActive, updatedAt: ctx.now };
  if (!isActive) {
    await assertNotLastOwner(tx, before);
    patch.tokenVersion = await revokeAllLogins(tx, before, ctx.now);
  } else {
    patch.failedLoginCount = 0;
    patch.lockedUntil = null;
  }
  const [after] = await tx
    .update(schema.accounts)
    .set(patch)
    .where(eq(schema.accounts.id, id))
    .returning();
  await writeAudit(
    tx,
    actor,
    {
      action: isActive ? 'ACCOUNT_ACTIVATE' : 'ACCOUNT_DEACTIVATE',
      entityType: 'account',
      entityId: id,
      before: snapshot(before),
      after: snapshot(after!),
    },
    ctx.now,
  );
  return publicAccount(after!);
}

/** O-09: OWNER sets a new temporary password; every login of that account ends. */
export async function resetPassword(
  tx: Tx,
  ctx: Ctx,
  actor: Actor,
  id: string,
  temporaryPassword: string,
) {
  assertPassword(temporaryPassword, 'temporaryPassword');
  const before = await lockAccount(tx, id);
  const tokenVersion = await revokeAllLogins(tx, before, ctx.now);
  const [after] = await tx
    .update(schema.accounts)
    .set({
      passwordHash: await hashSecret(temporaryPassword),
      mustChangePassword: true,
      tokenVersion,
      failedLoginCount: 0,
      lockedUntil: null,
      updatedAt: ctx.now,
    })
    .where(eq(schema.accounts.id, id))
    .returning();
  await writeAudit(
    tx,
    actor,
    { action: 'ACCOUNT_PASSWORD_RESET', entityType: 'account', entityId: id },
    ctx.now,
  );
  return publicAccount(after!);
}

/** O-09: OWNER clears the PIN; the user sets a new one at the next password login. OWNER never sees PINs. */
export async function resetPin(tx: Tx, ctx: Ctx, actor: Actor, id: string) {
  await lockAccount(tx, id);
  const [after] = await tx
    .update(schema.accounts)
    .set({ pinHash: null, updatedAt: ctx.now })
    .where(eq(schema.accounts.id, id))
    .returning();
  await writeAudit(
    tx,
    actor,
    { action: 'ACCOUNT_PIN_RESET', entityType: 'account', entityId: id },
    ctx.now,
  );
  return publicAccount(after!);
}

/** "Đăng xuất mọi thiết bị" — OWNER for anyone, everyone for themselves (REQ-ACC-03, AC-38). */
export async function logoutEverywhere(tx: Tx, ctx: Ctx, actor: Actor, id: string) {
  const before = await lockAccount(tx, id);
  const tokenVersion = await revokeAllLogins(tx, before, ctx.now);
  const [after] = await tx
    .update(schema.accounts)
    .set({ tokenVersion, updatedAt: ctx.now })
    .where(eq(schema.accounts.id, id))
    .returning();
  await writeAudit(
    tx,
    actor,
    { action: 'ACCOUNT_LOGOUT_ALL', entityType: 'account', entityId: id },
    ctx.now,
  );
  return publicAccount(after!);
}
