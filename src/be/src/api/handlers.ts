import { z } from 'zod';
import { normalizeVnPhone } from '../domain/auth';
import { assertBusinessDate } from '../domain/business-date';
import { ROLES } from '../domain/rbac';
import {
  AppError,
  PinUnlockFailures,
  changeOwnPassword,
  changeOwnPin,
  completeCredentialSetup,
  createAccount,
  getAccount,
  getSettings,
  listAccounts,
  listAudit,
  listDeviceAccounts,
  loginWithPassword,
  loginWithPin,
  logoutEverywhere,
  needsCredentialSetup,
  publicAccount,
  recordLogout,
  resetPassword,
  resetPin,
  setAccountActive,
  unlockWithPin,
  updateAccount,
  updateSetting,
} from '../services';
import { isPinLockRequired } from '../domain/auth';
import { DEVICE_COOKIE, readCookie } from './http';
import { defineRoute, loginRateLimit, type BaseRequest } from './route';

/**
 * API handlers (Fetch API Request → Response). `src/fe/app/api/**` re-exports them, so the same code
 * runs in Next.js and in the API tests.
 *
 * Session endpoints (login, PIN login, setup, unlock, logout, own password/PIN) do not take an
 * Idempotency-Key: they change the caller's own login, and retrying them is safe. Every business
 * mutation (accounts, settings, and later orders/payments) goes through `r.idempotent` (INV-08).
 */

function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const r = schema.safeParse(value);
  if (!r.success) {
    const field = r.error.issues[0]?.path.join('.');
    throw new AppError(
      'VALIDATION',
      'Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại.',
      field ? { field } : {},
    );
  }
  return r.data;
}

const uuid = z.string().uuid();
const idParam = (r: BaseRequest) => {
  const id = r.params.id;
  if (!id || !uuid.safeParse(id).success)
    throw new AppError('NOT_FOUND', 'Không tìm thấy tài khoản.');
  return id;
};
const accountRole = z.enum(
  ROLES.filter((x) => x === 'OWNER' || x === 'STAFF') as ['OWNER', 'STAFF'],
);
const text = (max: number) => z.string().max(max);

const pinFailures = new PinUnlockFailures();

// ── Auth (S-01, S-02) ─────────────────────────────────────────────────────────

export const login = defineRoute({ auth: 'none', loginLimit: true }, async (r) => {
  const input = parse(z.object({ phone: text(32), password: text(256) }), r.body);
  loginRateLimit(`phone:${normalizeVnPhone(input.phone) ?? input.phone}`, r.ctx.now);
  const result = await loginWithPassword(r.ctx, {
    ...input,
    deviceToken: readCookie(r.request, DEVICE_COOKIE),
  });
  return {
    body: { account: result.account, mustSetup: result.session.mcp },
    session: result.session,
    deviceToken: result.deviceToken,
  };
});

export const deviceAccounts = defineRoute({ auth: 'none' }, async (r) => ({
  body: { accounts: await listDeviceAccounts(r.ctx, readCookie(r.request, DEVICE_COOKIE)) },
}));

export const loginPin = defineRoute({ auth: 'none', loginLimit: true }, async (r) => {
  const input = parse(z.object({ accountId: uuid, pin: text(16) }), r.body);
  loginRateLimit(`account:${input.accountId}`, r.ctx.now);
  const result = await loginWithPin(r.ctx, {
    ...input,
    deviceToken: readCookie(r.request, DEVICE_COOKIE),
  });
  return {
    body: { account: result.account, mustSetup: false },
    session: result.session,
    deviceToken: result.deviceToken,
  };
});

export const me = defineRoute(
  { auth: 'account', allowDuringSetup: true, passive: true },
  async (r) => ({
    body: {
      account: publicAccount(r.account),
      mustSetup: needsCredentialSetup(r.account),
      pinLocked: isPinLockRequired(new Date(r.claims.la), r.ctx.now),
      sessionExpiresAt: new Date(r.claims.exp).toISOString(),
    },
  }),
);

export const setup = defineRoute({ auth: 'account', allowDuringSetup: true }, async (r) => {
  const input = parse(z.object({ newPassword: text(256).optional(), pin: text(16) }), r.body);
  const result = await completeCredentialSetup(r.ctx, r.account.id, input);
  return { body: { account: result.account }, session: result.session };
});

export const unlock = defineRoute({ auth: 'account' }, async (r) => {
  const input = parse(z.object({ pin: text(16) }), r.body);
  pinFailures.sweep(r.ctx.now.getTime());
  const session = await unlockWithPin(r.ctx, r.account, r.claims, input.pin, pinFailures);
  return { body: { ok: true }, session };
});

export const logout = defineRoute({ auth: 'account', allowDuringSetup: true }, async (r) => {
  await recordLogout(r.ctx, r.account.id);
  return { status: 204, session: 'clear' };
});

/** "Đăng xuất mọi thiết bị" of my own account (SRS 3.2 row "Đổi mật khẩu, PIN của chính mình…"). */
export const logoutAllMine = defineRoute(
  { auth: 'account', permission: 'self.credentials', allowDuringSetup: true },
  async (r) => {
    await r.ctx.db.transaction((tx) => logoutEverywhere(tx, r.ctx, r.actor, r.account.id));
    return { status: 204, session: 'clear' };
  },
);

export const changeMyPassword = defineRoute(
  { auth: 'account', permission: 'self.credentials' },
  async (r) => {
    const input = parse(z.object({ currentPassword: text(256), newPassword: text(256) }), r.body);
    const result = await changeOwnPassword(r.ctx, r.account.id, input);
    return { body: { account: result.account }, session: result.session };
  },
);

export const changeMyPin = defineRoute(
  { auth: 'account', permission: 'self.credentials' },
  async (r) => {
    const input = parse(z.object({ currentPassword: text(256), newPin: text(16) }), r.body);
    return { body: { account: await changeOwnPin(r.ctx, r.account.id, input) } };
  },
);

// ── Accounts (O-08, O-09) — OWNER only ────────────────────────────────────────

export const accountsList = defineRoute(
  { auth: 'account', permission: 'account.manage' },
  async (r) => ({
    body: { accounts: await listAccounts(r.ctx.db) },
  }),
);

export const accountsCreate = defineRoute(
  { auth: 'account', permission: 'account.manage' },
  async (r) => {
    const input = parse(
      z.object({
        phone: text(32),
        fullName: text(100),
        role: accountRole,
        temporaryPassword: text(256),
      }),
      r.body,
    );
    return r.idempotent(async (tx) => ({
      status: 201,
      body: { account: await createAccount(tx, r.ctx, r.actor, input) },
    }));
  },
);

export const accountsGet = defineRoute(
  { auth: 'account', permission: 'account.manage' },
  async (r) => ({
    body: { account: await getAccount(r.ctx.db, idParam(r)) },
  }),
);

export const accountsUpdate = defineRoute(
  { auth: 'account', permission: 'account.manage' },
  async (r) => {
    const id = idParam(r);
    const input = parse(
      z
        .object({
          phone: text(32).optional(),
          fullName: text(100).optional(),
          role: accountRole.optional(),
        })
        .strict(),
      r.body,
    );
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { account: await updateAccount(tx, r.ctx, r.actor, id, input) },
    }));
  },
);

export const accountsSetActive = defineRoute(
  { auth: 'account', permission: 'account.manage' },
  async (r) => {
    const id = idParam(r);
    const input = parse(z.object({ isActive: z.boolean() }), r.body);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { account: await setAccountActive(tx, r.ctx, r.actor, id, input.isActive) },
    }));
  },
);

export const accountsResetPassword = defineRoute(
  { auth: 'account', permission: 'account.manage' },
  async (r) => {
    const id = idParam(r);
    const input = parse(z.object({ temporaryPassword: text(256) }), r.body);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { account: await resetPassword(tx, r.ctx, r.actor, id, input.temporaryPassword) },
    }));
  },
);

export const accountsResetPin = defineRoute(
  { auth: 'account', permission: 'account.manage' },
  async (r) => {
    const id = idParam(r);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { account: await resetPin(tx, r.ctx, r.actor, id) },
    }));
  },
);

export const accountsLogoutAll = defineRoute(
  { auth: 'account', permission: 'account.manage' },
  async (r) => {
    const id = idParam(r);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { account: await logoutEverywhere(tx, r.ctx, r.actor, id) },
    }));
  },
);

// ── Audit log (O-14) — read-only, OWNER ───────────────────────────────────────

const vnDate = z.string().refine((v) => {
  try {
    assertBusinessDate(v);
    return true;
  } catch {
    return false;
  }
});

export const auditList = defineRoute({ auth: 'account', permission: 'audit.view' }, async (r) => {
  const q = Object.fromEntries(new URL(r.request.url).searchParams);
  const f = parse(
    z.object({
      actorType: z.enum(['ACCOUNT', 'GUEST_DEVICE', 'BAR_DEVICE', 'SYSTEM']).optional(),
      actorId: uuid.optional(),
      action: text(64).optional(),
      from: vnDate.optional(),
      to: vnDate.optional(),
      cursor: z.coerce.number().int().positive().optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
    }),
    q,
  );
  const page = await listAudit(r.ctx.db, { ...f, fromDate: f.from, toDate: f.to });
  return { body: page };
});

// ── Settings (O-17 arrives in Sprint 5; API is ready) ─────────────────────────

export const settingsGet = defineRoute({ auth: 'account' }, async (r) => ({
  body: { settings: await getSettings(r.ctx.db) },
}));

export const settingsUpdate = defineRoute(
  { auth: 'account', permission: 'settings.manage' },
  async (r) => {
    const key = r.params.key ?? '';
    const input = parse(z.object({ value: z.unknown() }), r.body);
    return r.idempotent(async (tx) => ({
      status: 200,
      body: { setting: await updateSetting(tx, r.ctx, r.actor, key, input.value) },
    }));
  },
);
