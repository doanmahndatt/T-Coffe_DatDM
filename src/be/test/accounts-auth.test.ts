import { eq, sql as dsql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { schema } from '@tcoffee/db';
import { LOCKOUT_DURATION_MS } from '../src/domain/auth';
import {
  AppError,
  PinUnlockFailures,
  accountActor,
  assertNotPinLocked,
  authenticate,
  changeOwnPassword,
  completeCredentialSetup,
  createAccount,
  listAudit,
  listDeviceAccounts,
  loginWithPassword,
  loginWithPin,
  logoutEverywhere,
  resetPassword,
  resetPin,
  setAccountActive,
  unlockWithPin,
  updateAccount,
  SYSTEM_ACTOR,
  type Ctx,
} from '../src/services';
import { hashSecret } from '../src/infra/password';
import { resetDb, testDb } from './db';

const T0 = new Date('2026-12-02T03:00:00Z');
const at = (ms: number) => new Date(T0.getTime() + ms);

async function ctx(now = T0): Promise<Ctx> {
  return { db: (await testDb()).db, now };
}

async function expectError(p: Promise<unknown>, code: string) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).code).toBe(code);
  return err as AppError;
}

/** An OWNER created like the bootstrap command does: own password + PIN, nothing to change. */
async function seedOwner(phone = '0900000001', name = 'Chủ quán') {
  const { db } = await testDb();
  const [row] = await db
    .insert(schema.accounts)
    .values({
      phone,
      fullName: name,
      role: 'OWNER',
      passwordHash: await hashSecret('owner-password'),
      pinHash: await hashSecret('1111'),
      mustChangePassword: false,
    })
    .returning();
  return row!;
}

async function createStaff(owner: { id: string }, phone = '0912345678') {
  const c = await ctx();
  return c.db.transaction((tx) =>
    createAccount(tx, c, accountActor(owner.id), {
      phone,
      fullName: 'Nhân viên A',
      role: 'STAFF',
      temporaryPassword: 'temp-pass-1',
    }),
  );
}

async function auditActions(entityId: string) {
  const { db } = await testDb();
  const rows = await db
    .select()
    .from(schema.auditLogs)
    .where(eq(schema.auditLogs.entityId, entityId));
  return rows.map((r) => r.action);
}

beforeEach(resetDb);

describe('accounts (REQ-ACC-01, INV-06)', () => {
  it('OWNER creates STAFF with a temporary password; audit row has no secrets', async () => {
    const owner = await seedOwner();
    const staff = await createStaff(owner, '+84 912 345 678');
    expect(staff).toMatchObject({
      phone: '0912345678',
      role: 'STAFF',
      mustChangePassword: true,
      hasPin: false,
    });
    const { db } = await testDb();
    const [log] = await db
      .select()
      .from(schema.auditLogs)
      .where(eq(schema.auditLogs.entityId, staff.id));
    expect(log).toMatchObject({
      actorType: 'ACCOUNT',
      actorId: owner.id,
      action: 'ACCOUNT_CREATE',
    });
    expect(JSON.stringify(log)).not.toMatch(/argon2|temp-pass/);
  });

  it('phone numbers are unique after normalisation', async () => {
    const owner = await seedOwner();
    await createStaff(owner, '0912345678');
    await expectError(createStaff(owner, '84912345678'), 'PHONE_TAKEN');
  });

  it('a failed mutation leaves no audit row (same transaction)', async () => {
    const owner = await seedOwner();
    await expectError(createStaff(owner, 'bad'), 'VALIDATION');
    const { db } = await testDb();
    const [{ n }] = (await db.execute(
      dsql`select count(*)::int as n from audit_logs`,
    )) as unknown as [{ n: number }];
    expect(n).toBe(0);
  });

  it('password must have at least 8 characters', async () => {
    const owner = await seedOwner();
    const c = await ctx();
    await expectError(
      c.db.transaction((tx) =>
        createAccount(tx, c, accountActor(owner.id), {
          phone: '0912345678',
          fullName: 'X',
          role: 'STAFF',
          temporaryPassword: '1234567',
        }),
      ),
      'VALIDATION',
    );
  });
});

describe('password login and lockout (REQ-ACC-04)', () => {
  it('4 failures warn, the 5th locks for 15 minutes, then it opens again', async () => {
    const owner = await seedOwner();
    const c = await ctx();
    for (let i = 1; i <= 3; i++) {
      await expectError(
        loginWithPassword(c, { phone: owner.phone, password: 'wrong', deviceToken: null }),
        'INVALID_CREDENTIALS',
      );
    }
    const fourth = await expectError(
      loginWithPassword(c, { phone: owner.phone, password: 'wrong', deviceToken: null }),
      'INVALID_CREDENTIALS',
    );
    expect(fourth.details.attemptsLeft).toBe(1);
    const fifth = await expectError(
      loginWithPassword(c, { phone: owner.phone, password: 'wrong', deviceToken: null }),
      'ACCOUNT_LOCKED',
    );
    expect(fifth.details.retryAfterSec).toBe(900);
    // Correct password while locked is still refused.
    await expectError(
      loginWithPassword(await ctx(at(60_000)), {
        phone: owner.phone,
        password: 'owner-password',
        deviceToken: null,
      }),
      'ACCOUNT_LOCKED',
    );
    expect(await auditActions(owner.id)).toContain('ACCOUNT_LOCKED');
    const ok = await loginWithPassword(await ctx(at(LOCKOUT_DURATION_MS)), {
      phone: owner.phone,
      password: 'owner-password',
      deviceToken: null,
    });
    expect(ok.account.id).toBe(owner.id);
  });

  it('unknown phone and wrong password give the same error', async () => {
    await seedOwner();
    const c = await ctx();
    const a = await expectError(
      loginWithPassword(c, { phone: '0999999999', password: 'x'.repeat(8), deviceToken: null }),
      'INVALID_CREDENTIALS',
    );
    expect(a.message).toBe('Số điện thoại hoặc mật khẩu không đúng.');
    const b = await expectError(
      loginWithPassword(c, { phone: '0900000001', password: 'x'.repeat(8), deviceToken: null }),
      'INVALID_CREDENTIALS',
    );
    expect(b.message).toBe(a.message);
  });
});

describe('first login and PIN on a trusted device (REQ-ACC-06, AC-38)', () => {
  it('new STAFF must set password + PIN, then can log in with PIN only on the same device', async () => {
    const owner = await seedOwner();
    const staff = await createStaff(owner);
    const c = await ctx();
    const first = await loginWithPassword(c, {
      phone: staff.phone,
      password: 'temp-pass-1',
      deviceToken: null,
    });
    expect(first.session.mcp).toBe(true);
    // Not listed for PIN yet: setup not done.
    expect(await listDeviceAccounts(c, first.deviceToken)).toEqual([]);

    await expectError(
      completeCredentialSetup(c, staff.id, { newPassword: 'temp-pass-1', pin: '1234' }),
      'VALIDATION',
    );
    const setup = await completeCredentialSetup(c, staff.id, {
      newPassword: 'my-own-pass',
      pin: '0000',
    });
    expect(setup.session.mcp).toBe(false);

    expect(await listDeviceAccounts(c, first.deviceToken)).toEqual([
      { id: staff.id, fullName: 'Nhân viên A' },
    ]);
    const pinLogin = await loginWithPin(c, {
      deviceToken: first.deviceToken,
      accountId: staff.id,
      pin: '0000',
    });
    expect(pinLogin.account.id).toBe(staff.id);

    // Another device never logged in with the password → refused.
    await expectError(
      loginWithPin(c, { deviceToken: 'other-device-token', accountId: staff.id, pin: '0000' }),
      'DEVICE_NOT_TRUSTED',
    );
    await expectError(
      loginWithPin(c, { deviceToken: null, accountId: staff.id, pin: '0000' }),
      'DEVICE_NOT_TRUSTED',
    );
  });

  it('wrong PINs share the lockout counter with passwords', async () => {
    const owner = await seedOwner();
    const c = await ctx();
    const { deviceToken } = await loginWithPassword(c, {
      phone: owner.phone,
      password: 'owner-password',
      deviceToken: null,
    });
    for (let i = 0; i < 4; i++)
      await expectError(
        loginWithPin(c, { deviceToken, accountId: owner.id, pin: '9999' }),
        'INVALID_CREDENTIALS',
      );
    await expectError(
      loginWithPassword(c, { phone: owner.phone, password: 'wrong', deviceToken }),
      'ACCOUNT_LOCKED',
    );
  });

  it('"Đăng xuất mọi thiết bị" ends sessions and PIN login on every device', async () => {
    const owner = await seedOwner();
    const c = await ctx();
    const login = await loginWithPassword(c, {
      phone: owner.phone,
      password: 'owner-password',
      deviceToken: null,
    });
    await authenticate(c, login.session);
    await c.db.transaction((tx) => logoutEverywhere(tx, c, accountActor(owner.id), owner.id));
    await expectError(authenticate(c, login.session), 'UNAUTHENTICATED');
    await expectError(
      loginWithPin(c, { deviceToken: login.deviceToken, accountId: owner.id, pin: '1111' }),
      'DEVICE_NOT_TRUSTED',
    );
    // Password login re-trusts the device.
    const again = await loginWithPassword(c, {
      phone: owner.phone,
      password: 'owner-password',
      deviceToken: login.deviceToken,
    });
    await loginWithPin(c, { deviceToken: again.deviceToken, accountId: owner.id, pin: '1111' });
  });

  it('OWNER resets PIN → user must set a new one; reset password → temporary password again', async () => {
    const owner = await seedOwner();
    const staff = await createStaff(owner);
    const c = await ctx();
    const login = await loginWithPassword(c, {
      phone: staff.phone,
      password: 'temp-pass-1',
      deviceToken: null,
    });
    await completeCredentialSetup(c, staff.id, { newPassword: 'my-own-pass', pin: '4321' });

    await c.db.transaction((tx) => resetPin(tx, c, accountActor(owner.id), staff.id));
    await expectError(
      loginWithPin(c, { deviceToken: login.deviceToken, accountId: staff.id, pin: '4321' }),
      'DEVICE_NOT_TRUSTED',
    );
    const relogin = await loginWithPassword(c, {
      phone: staff.phone,
      password: 'my-own-pass',
      deviceToken: login.deviceToken,
    });
    expect(relogin.session.mcp).toBe(true);
    await completeCredentialSetup(c, staff.id, { pin: '5678' });

    await c.db.transaction((tx) =>
      resetPassword(tx, c, accountActor(owner.id), staff.id, 'another-temp'),
    );
    await expectError(authenticate(c, relogin.session), 'UNAUTHENTICATED');
    const afterReset = await loginWithPassword(c, {
      phone: staff.phone,
      password: 'another-temp',
      deviceToken: login.deviceToken,
    });
    expect(afterReset.session.mcp).toBe(true);
  });

  it('changing your own password ends other logins and returns a fresh session', async () => {
    const owner = await seedOwner();
    const c = await ctx();
    const login = await loginWithPassword(c, {
      phone: owner.phone,
      password: 'owner-password',
      deviceToken: null,
    });
    await expectError(
      changeOwnPassword(c, owner.id, { currentPassword: 'nope', newPassword: 'new-password' }),
      'VALIDATION',
    );
    const changed = await changeOwnPassword(c, owner.id, {
      currentPassword: 'owner-password',
      newPassword: 'new-password',
    });
    await expectError(authenticate(c, login.session), 'UNAUTHENTICATED');
    await authenticate(c, changed.session);
  });
});

describe('revocation (REQ-ACC-03, AC-27) and last OWNER (REQ-ACC-07, AC-39)', () => {
  it('deactivated STAFF gets 401 on the next request; the name stays in the audit log', async () => {
    const owner = await seedOwner();
    const staff = await createStaff(owner);
    const c = await ctx();
    const login = await loginWithPassword(c, {
      phone: staff.phone,
      password: 'temp-pass-1',
      deviceToken: null,
    });
    await authenticate(c, login.session);
    await c.db.transaction((tx) =>
      setAccountActive(tx, c, accountActor(owner.id), staff.id, false),
    );
    await expectError(authenticate(c, login.session), 'UNAUTHENTICATED');
    await expectError(
      loginWithPassword(c, { phone: staff.phone, password: 'temp-pass-1', deviceToken: null }),
      'INVALID_CREDENTIALS',
    );

    const logs = await listAudit(c.db, { actorId: staff.id });
    expect(logs.items.length).toBeGreaterThan(0);
    expect(logs.items.every((l) => l.actorName === 'Nhân viên A')).toBe(true);
  });

  it('the only active OWNER cannot deactivate or demote themselves', async () => {
    const owner = await seedOwner();
    const c = await ctx();
    await expectError(
      c.db.transaction((tx) => setAccountActive(tx, c, accountActor(owner.id), owner.id, false)),
      'LAST_OWNER',
    );
    await expectError(
      c.db.transaction((tx) =>
        updateAccount(tx, c, accountActor(owner.id), owner.id, { role: 'STAFF' }),
      ),
      'LAST_OWNER',
    );
    const { db } = await testDb();
    const [row] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, owner.id));
    expect(row).toMatchObject({ isActive: true, role: 'OWNER' });
  });

  it('with two OWNERs, one may be deactivated', async () => {
    const owner = await seedOwner();
    const second = await seedOwner('0900000002', 'Chủ 2');
    const c = await ctx();
    const r = await c.db.transaction((tx) =>
      setAccountActive(tx, c, accountActor(owner.id), second.id, false),
    );
    expect(r.isActive).toBe(false);
    await expectError(
      c.db.transaction((tx) => setAccountActive(tx, c, accountActor(owner.id), owner.id, false)),
      'LAST_OWNER',
    );
  });
});

describe('PIN lock (SRS 3.3)', () => {
  it('guarded endpoints refuse after 15 idle minutes; 5 wrong PINs require the password', async () => {
    const owner = await seedOwner();
    const c = await ctx();
    const { session } = await loginWithPassword(c, {
      phone: owner.phone,
      password: 'owner-password',
      deviceToken: null,
    });
    assertNotPinLocked(session, at(15 * 60_000));
    expect(() => assertNotPinLocked(session, at(15 * 60_000 + 1))).toThrow(AppError);

    const failures = new PinUnlockFailures();
    const account = await authenticate(c, session);
    const unlocked = await unlockWithPin(
      await ctx(at(16 * 60_000)),
      account,
      session,
      '1111',
      failures,
    );
    expect(unlocked.la).toBe(at(16 * 60_000).getTime());

    for (let i = 0; i < 4; i++)
      await expectError(unlockWithPin(c, account, session, '0000', failures), 'VALIDATION');
    await expectError(unlockWithPin(c, account, session, '0000', failures), 'PASSWORD_REQUIRED');
  });
});

describe('audit log is insert-only (REQ-LOG-03)', () => {
  it('UPDATE and DELETE are rejected by the database', async () => {
    const owner = await seedOwner();
    await createStaff(owner);
    const { sql } = await testDb();
    await expect(sql`update audit_logs set action = 'X'`).rejects.toThrow(/insert-only/);
    await expect(sql`delete from audit_logs`).rejects.toThrow(/insert-only/);
  });

  it('SYSTEM rows have no actor id', async () => {
    const owner = await seedOwner();
    const c = await ctx();
    for (let i = 0; i < 5; i++)
      await loginWithPassword(c, {
        phone: owner.phone,
        password: 'bad-pass',
        deviceToken: null,
      }).catch(() => {});
    const logs = await listAudit(c.db, { actorType: SYSTEM_ACTOR.type });
    expect(logs.items[0]).toMatchObject({ action: 'ACCOUNT_LOCKED', actorId: null });
  });
});
