import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { schema } from '@tcoffee/db';
import {
  configureApi,
  defineRoute,
  handlers as h,
  resetLimiters,
  type RouteHandler,
} from '../src/api';
import { hashSecret } from '../src/infra/password';
import { resetDb, testDb } from './db';

let clock = new Date('2026-12-02T03:00:00Z');
const advance = (ms: number) => (clock = new Date(clock.getTime() + ms));

beforeAll(async () => {
  const { db } = await testDb();
  configureApi({ db: () => db, now: () => clock });
});
beforeEach(async () => {
  clock = new Date('2026-12-02T03:00:00Z');
  resetLimiters();
  await resetDb();
});

/** One browser on one phone: keeps its cookies like a real one would. */
class Browser {
  cookies = new Map<string, string>();
  constructor(readonly ip = '203.0.113.10') {}

  async call(
    handler: RouteHandler,
    opts: {
      method?: string;
      body?: unknown;
      params?: Record<string, string>;
      query?: string;
      key?: string | null;
    } = {},
  ) {
    const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
    const headers = new Headers({ 'cf-connecting-ip': this.ip });
    if (this.cookies.size)
      headers.set(
        'cookie',
        [...this.cookies].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; '),
      );
    if (opts.body !== undefined) headers.set('content-type', 'application/json');
    const key = opts.key === undefined ? (method === 'GET' ? null : randomUUID()) : opts.key;
    if (key) headers.set('idempotency-key', key);
    const req = new Request(`http://localhost/api/test${opts.query ?? ''}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    // Like Next.js: params resolves to undefined on routes without dynamic segments.
    const res = await handler(req, { params: Promise.resolve(opts.params) });
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split('; ');
      const [name, value] = [
        pair!.slice(0, pair!.indexOf('=')),
        decodeURIComponent(pair!.slice(pair!.indexOf('=') + 1)),
      ];
      if (attrs.includes('Max-Age=0')) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    // REQ-ACC-02: no response ever carries a hash.
    expect(text).not.toMatch(/argon2|password_?hash|pin_?hash/i);
    return { status: res.status, json, setCookie: res.headers.getSetCookie() };
  }

  login(phone: string, password: string) {
    return this.call(h.login, { body: { phone, password } });
  }
}

async function seedOwner(phone = '0900000001') {
  const { db } = await testDb();
  const [row] = await db
    .insert(schema.accounts)
    .values({
      phone,
      fullName: 'Chủ quán',
      role: 'OWNER',
      passwordHash: await hashSecret('owner-password'),
      pinHash: await hashSecret('1111'),
      mustChangePassword: false,
    })
    .returning();
  return row!;
}

async function ownerBrowser() {
  const owner = await seedOwner();
  const b = new Browser();
  expect((await b.login(owner.phone, 'owner-password')).status).toBe(200);
  return { owner, b };
}

/** OWNER creates STAFF; STAFF logs in on their own phone and finishes first-login setup. */
async function readyStaff(ownerB: Browser, phone = '0912345678') {
  const created = await ownerB.call(h.accountsCreate, {
    body: { phone, fullName: 'Nhân viên A', role: 'STAFF', temporaryPassword: 'temp-pass-1' },
  });
  expect(created.status).toBe(201);
  const phoneB = new Browser('203.0.113.10'); // same shop Wi-Fi, same public IP
  expect((await phoneB.login(phone, 'temp-pass-1')).json.mustSetup).toBe(true);
  expect(
    (await phoneB.call(h.setup, { body: { newPassword: 'staff-password', pin: '2468' } })).status,
  ).toBe(200);
  return { id: created.json.account.id as string, b: phoneB };
}

describe('cookies', () => {
  it('session and device cookies are httpOnly + SameSite=Lax', async () => {
    const owner = await seedOwner();
    const r = await new Browser().login(owner.phone, 'owner-password');
    expect(r.setCookie).toHaveLength(2);
    for (const c of r.setCookie) expect(c).toMatch(/HttpOnly; SameSite=Lax/);
  });

  it('a tampered session cookie is 401', async () => {
    const { b } = await ownerBrowser();
    b.cookies.set('tc_session', b.cookies.get('tc_session')!.slice(0, -2) + 'xx');
    expect((await b.call(h.me)).status).toBe(401);
  });

  it('mutations must be JSON (CSRF defence)', async () => {
    const { b } = await ownerBrowser();
    const res = await h.accountsCreate(
      new Request('http://localhost/api/accounts', {
        method: 'POST',
        headers: {
          cookie: `tc_session=${b.cookies.get('tc_session')}`,
          'content-type': 'text/plain',
          'idempotency-key': randomUUID(),
        },
        body: '{}',
      }),
    );
    expect(res.status).toBe(400);
  });
});

describe('RBAC on every Sprint 1 endpoint (SRS 3.2, RoleQA "API trực tiếp")', () => {
  const ownerOnly: [
    string,
    RouteHandler,
    { method?: string; body?: unknown; withId?: boolean; params?: Record<string, string> },
  ][] = [
    ['GET /accounts', h.accountsList, {}],
    [
      'POST /accounts',
      h.accountsCreate,
      {
        body: { phone: '0987654321', fullName: 'X', role: 'OWNER', temporaryPassword: 'abcdefgh' },
      },
    ],
    ['GET /accounts/:id', h.accountsGet, { withId: true }],
    [
      'PATCH /accounts/:id',
      h.accountsUpdate,
      { method: 'PATCH', body: { role: 'OWNER' }, withId: true },
    ],
    ['POST /accounts/:id/active', h.accountsSetActive, { body: { isActive: false }, withId: true }],
    [
      'POST /accounts/:id/reset-password',
      h.accountsResetPassword,
      { body: { temporaryPassword: 'abcdefgh' }, withId: true },
    ],
    ['POST /accounts/:id/reset-pin', h.accountsResetPin, { body: {}, withId: true }],
    ['POST /accounts/:id/logout-all', h.accountsLogoutAll, { body: {}, withId: true }],
    ['GET /audit-logs', h.auditList, {}],
    [
      'PUT /settings/:key',
      h.settingsUpdate,
      { method: 'PUT', body: { value: 1 }, params: { key: 'qr_display_ttl_min' } },
    ],
  ];

  it.each(ownerOnly)('STAFF → 403 on %s', async (_name, handler, o) => {
    const { b: ownerB } = await ownerBrowser();
    const staff = await readyStaff(ownerB);
    const params = o.params ?? (o.withId ? { id: staff.id } : {});
    const r = await staff.b.call(handler, { method: o.method, body: o.body, params });
    expect(r.status).toBe(403);
    expect(r.json.error.code).toBe('FORBIDDEN');
  });

  it.each(ownerOnly)('no session → 401 on %s', async (_name, handler, o) => {
    const r = await new Browser().call(handler, {
      method: o.method,
      body: o.body,
      params: o.params ?? { id: randomUUID() },
    });
    expect(r.status).toBe(401);
  });

  it('STAFF can use own-account endpoints and read settings', async () => {
    const { b: ownerB } = await ownerBrowser();
    const staff = await readyStaff(ownerB);
    expect((await staff.b.call(h.me)).json.account.role).toBe('STAFF');
    expect((await staff.b.call(h.settingsGet)).status).toBe(200);
    expect(
      (
        await staff.b.call(h.changeMyPin, {
          body: { currentPassword: 'staff-password', newPin: '1357' },
        })
      ).status,
    ).toBe(200);
  });
});

describe('first login (REQ-ACC-06, RoleQA "Lần đăng nhập đầu")', () => {
  it('before setup every business API is refused; me/setup/logout work', async () => {
    const { b: ownerB } = await ownerBrowser();
    await ownerB.call(h.accountsCreate, {
      body: { phone: '0912345678', fullName: 'A', role: 'OWNER', temporaryPassword: 'temp-pass-1' },
    });
    const b = new Browser();
    await b.login('0912345678', 'temp-pass-1');
    for (const handler of [h.settingsGet, h.accountsList, h.auditList]) {
      const r = await b.call(handler);
      expect(r.status).toBe(403);
      expect(r.json.error.code).toBe('CREDENTIALS_CHANGE_REQUIRED');
    }
    expect(
      (await b.call(h.changeMyPin, { body: { currentPassword: 'temp-pass-1', newPin: '1234' } }))
        .status,
    ).toBe(403);
    expect((await b.call(h.me)).json).toMatchObject({ mustSetup: true });
    expect((await b.call(h.setup, { body: { newPassword: 'short', pin: '1234' } })).status).toBe(
      400,
    );
    expect(
      (await b.call(h.setup, { body: { newPassword: 'long-enough', pin: '12345' } })).status,
    ).toBe(400);
    expect(
      (await b.call(h.setup, { body: { newPassword: 'long-enough', pin: '0000' } })).status,
    ).toBe(200);
    expect((await b.call(h.accountsList)).status).toBe(200);
  });

  it('OWNER cannot see or set anyone’s PIN; temporary password < 8 is refused', async () => {
    const { b } = await ownerBrowser();
    const r = await b.call(h.accountsCreate, {
      body: { phone: '0912345678', fullName: 'A', role: 'STAFF', temporaryPassword: '1234567' },
    });
    expect(r.status).toBe(400);
    const ok = await b.call(h.accountsCreate, {
      body: {
        phone: '0912345678',
        fullName: 'A',
        role: 'STAFF',
        temporaryPassword: '12345678',
        pin: '1234',
      },
    });
    expect(ok.status).toBe(201);
    expect(ok.json.account.hasPin).toBe(false);
    expect(Object.keys(ok.json.account)).not.toContain('pin');
  });
});

describe('AC-27: deactivated STAFF', () => {
  it('next request is 401, the account still exists, audit keeps the name', async () => {
    const { b: ownerB } = await ownerBrowser();
    const staff = await readyStaff(ownerB);
    expect((await staff.b.call(h.me)).status).toBe(200);
    expect(
      (
        await ownerB.call(h.accountsSetActive, {
          body: { isActive: false },
          params: { id: staff.id },
        })
      ).status,
    ).toBe(200);
    const after = await staff.b.call(h.me);
    expect(after.status).toBe(401);
    expect(staff.b.cookies.has('tc_session')).toBe(false);
    expect((await staff.b.login('0912345678', 'staff-password')).status).toBe(401);

    const list = await ownerB.call(h.accountsList);
    expect(list.json.accounts.find((a: { id: string }) => a.id === staff.id)).toMatchObject({
      isActive: false,
    });
    const logs = await ownerB.call(h.auditList, { query: `?actorId=${staff.id}` });
    expect(logs.json.items.length).toBeGreaterThan(0);
    expect(logs.json.items.every((l: { actorName: string }) => l.actorName === 'Nhân viên A')).toBe(
      true,
    );
  });
});

describe('AC-38: PIN login on a trusted device', () => {
  it('works on phone P, refused on Q, and "Đăng xuất mọi thiết bị" ends it', async () => {
    const { b: ownerB } = await ownerBrowser();
    const staff = await readyStaff(ownerB);
    const P = staff.b;
    expect((await P.call(h.logout, { body: {} })).status).toBe(204);
    const listed = await P.call(h.deviceAccounts);
    expect(listed.json.accounts).toEqual([{ id: staff.id, fullName: 'Nhân viên A' }]);
    expect((await P.call(h.loginPin, { body: { accountId: staff.id, pin: '2468' } })).status).toBe(
      200,
    );

    const Q = new Browser('198.51.100.7');
    expect((await Q.call(h.deviceAccounts)).json.accounts).toEqual([]);
    const q = await Q.call(h.loginPin, { body: { accountId: staff.id, pin: '2468' } });
    expect(q.status).toBe(401);
    expect(q.json.error.code).toBe('DEVICE_NOT_TRUSTED');

    expect(
      (await ownerB.call(h.accountsLogoutAll, { body: {}, params: { id: staff.id } })).status,
    ).toBe(200);
    expect((await P.call(h.me)).status).toBe(401);
    expect((await P.call(h.deviceAccounts)).json.accounts).toEqual([]);
    expect((await P.call(h.loginPin, { body: { accountId: staff.id, pin: '2468' } })).status).toBe(
      401,
    );
    expect((await P.login('0912345678', 'staff-password')).status).toBe(200);
  });

  it('wrong PIN warns at the 4th and locks at the 5th, shared with passwords', async () => {
    const { b: ownerB } = await ownerBrowser();
    const staff = await readyStaff(ownerB);
    await staff.b.call(h.logout, { body: {} });
    await staff.b.login('0912345678', 'wrong-pass');
    for (let i = 0; i < 2; i++)
      await staff.b.call(h.loginPin, { body: { accountId: staff.id, pin: '0000' } });
    const fourth = await staff.b.call(h.loginPin, { body: { accountId: staff.id, pin: '0000' } });
    expect(fourth.json.error.attemptsLeft).toBe(1);
    const fifth = await staff.b.call(h.loginPin, { body: { accountId: staff.id, pin: '0000' } });
    expect(fifth.status).toBe(423);
    expect(fifth.json.error.message).toMatch(/15 phút/);
  });

  it('own "Đăng xuất mọi thiết bị" logs me out on every device', async () => {
    const { owner, b } = await ownerBrowser();
    const other = new Browser();
    await other.login(owner.phone, 'owner-password');
    expect((await b.call(h.logoutAllMine, { body: {} })).status).toBe(204);
    expect((await other.call(h.me)).status).toBe(401);
    expect((await b.call(h.me)).status).toBe(401);
  });
});

describe('AC-39: last OWNER', () => {
  it('cannot deactivate or demote the only active OWNER', async () => {
    const { owner, b } = await ownerBrowser();
    const d = await b.call(h.accountsSetActive, {
      body: { isActive: false },
      params: { id: owner.id },
    });
    expect(d.status).toBe(409);
    expect(d.json.error.code).toBe('LAST_OWNER');
    const r = await b.call(h.accountsUpdate, {
      method: 'PATCH',
      body: { role: 'STAFF' },
      params: { id: owner.id },
    });
    expect(r.status).toBe(409);
    expect((await b.call(h.me)).json.account).toMatchObject({ role: 'OWNER', isActive: true });
  });

  it('a second OWNER can be deactivated, a STAFF promoted then the first OWNER demoted', async () => {
    const { owner, b } = await ownerBrowser();
    const staff = await readyStaff(b);
    expect(
      (
        await b.call(h.accountsUpdate, {
          method: 'PATCH',
          body: { role: 'OWNER' },
          params: { id: staff.id },
        })
      ).status,
    ).toBe(200);
    // Promoted user's old session carried role STAFF; role is read from DB so they are OWNER now.
    expect((await staff.b.call(h.accountsList)).status).toBe(401); // role change bumps token_version
    expect(
      (
        await b.call(h.accountsUpdate, {
          method: 'PATCH',
          body: { role: 'STAFF' },
          params: { id: owner.id },
        })
      ).status,
    ).toBe(200);
  });
});

describe('idempotency through the API (INV-08)', () => {
  it('missing key → 400; retry with the same key creates one account', async () => {
    const { b } = await ownerBrowser();
    const body = {
      phone: '0912345678',
      fullName: 'A',
      role: 'STAFF',
      temporaryPassword: 'temp-pass-1',
    };
    expect((await b.call(h.accountsCreate, { body, key: null })).status).toBe(400);
    const key = randomUUID();
    const first = await b.call(h.accountsCreate, { body, key });
    const retry = await b.call(h.accountsCreate, { body, key });
    expect(retry).toMatchObject({ status: 201, json: first.json });
    expect((await b.call(h.accountsCreate, { body: { ...body, fullName: 'B' }, key })).status).toBe(
      422,
    );
    expect((await b.call(h.accountsList)).json.accounts).toHaveLength(2);
  });
});

describe('PIN lock enforced by the server (SRS 3.3)', () => {
  // Cash and shift endpoints arrive in Sprint 3/5 with `pinGuard: true`; this stands in for them.
  const guarded = defineRoute({ auth: 'account', pinGuard: true }, async () => ({
    body: { ok: true },
  }));

  it('after 15 idle minutes a guarded call is 423 until PIN unlock; 5 wrong PINs need the password', async () => {
    const { b } = await ownerBrowser();
    advance(10 * 60_000);
    expect((await b.call(guarded)).status).toBe(200); // activity resets the timer
    advance(15 * 60_000 + 1);
    expect((await b.call(h.me)).json.pinLocked).toBe(true);
    expect((await b.call(h.me)).json.pinLocked).toBe(true); // reading does not unlock
    expect((await b.call(h.settingsGet)).status).toBe(200); // other screens are not PIN-locked
    expect((await b.call(guarded)).json.error.code).toBe('PIN_REQUIRED');
    expect((await b.call(h.unlock, { body: { pin: '1111' } })).status).toBe(200);
    expect((await b.call(guarded)).status).toBe(200);

    advance(16 * 60_000);
    for (let i = 0; i < 4; i++)
      expect((await b.call(h.unlock, { body: { pin: '0000' } })).status).toBe(400);
    const fifth = await b.call(h.unlock, { body: { pin: '0000' } });
    expect(fifth.json.error.code).toBe('PASSWORD_REQUIRED');
    expect(b.cookies.has('tc_session')).toBe(false);
  });
});

describe('rate limits (REQ-NFR-15)', () => {
  it('login: 10 per minute per account', async () => {
    const owner = await seedOwner();
    const b = new Browser();
    for (let i = 0; i < 10; i++) await b.login(owner.phone, 'wrong-pass');
    const r = await b.login(owner.phone, 'owner-password');
    expect(r.status).toBe(429);
  });
});

describe('audit log has no write API (REQ-LOG-03)', () => {
  it('the route file exports GET only, and no route anywhere exports DELETE', async () => {
    const appApi = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../fe/app/api');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = path.join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (f === 'route.ts') files.push(p);
      }
    };
    walk(appApi);
    const audit = readFileSync(path.join(appApi, 'audit-logs/route.ts'), 'utf8');
    expect(audit).toMatch(/export const GET/);
    expect(audit).not.toMatch(/export const (POST|PUT|PATCH|DELETE)/);
    for (const f of files)
      expect(readFileSync(f, 'utf8')).not.toMatch(/export (const|async function) DELETE/);
  });
});
