import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { schema } from '@tcoffee/db';
import { handlers as h, type RouteHandler } from '../src/api';
import { hashSecret } from '../src/infra/password';
import { testDb } from './db';

/** One browser on one phone: keeps its cookies like a real one would. */
export class Browser {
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
      /** Extra request headers, e.g. x-forwarded-proto to act as if Cloudflare forwarded it. */
      headers?: Record<string, string>;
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
    for (const [k, v] of Object.entries(opts.headers ?? {})) headers.set(k, v);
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

export async function seedOwner(phone = '0900000001') {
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

export async function ownerBrowser() {
  const owner = await seedOwner();
  const b = new Browser();
  expect((await b.login(owner.phone, 'owner-password')).status).toBe(200);
  return { owner, b };
}

/** OWNER creates STAFF; STAFF logs in on their own phone and finishes first-login setup. */
export async function readyStaff(ownerB: Browser, phone = '0912345678') {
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
