import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { schema } from '@tcoffee/db';
import {
  AppError,
  SYSTEM_ACTOR,
  getSettings,
  listAudit,
  runIdempotent,
  updateSetting,
  type Ctx,
} from '../src/services';
import { IDEMPOTENCY_TTL_MS } from '../src/domain/idempotency';
import { resetDb, testDb } from './db';

const T0 = new Date('2026-12-02T03:00:00Z');
async function ctx(now = T0): Promise<Ctx> {
  return { db: (await testDb()).db, now };
}

beforeEach(resetDb);

describe('runIdempotent (INV-08)', () => {
  const req = (key: string | null, body: unknown = { a: 1 }) => ({
    actorScope: 'account:test',
    key,
    method: 'POST',
    endpoint: '/api/x',
    body,
  });

  it('same key + same body → the operation runs once and the stored response is replayed', async () => {
    const c = await ctx();
    let runs = 0;
    const op = async () => ({ status: 201, body: { n: ++runs } });
    const key = randomUUID();
    const first = await runIdempotent(c, req(key), op);
    const second = await runIdempotent(c, req(key, { a: 1 }), op);
    expect(first).toEqual({ status: 201, body: { n: 1 }, replayed: false });
    expect(second).toEqual({ status: 201, body: { n: 1 }, replayed: true });
    expect(runs).toBe(1);
  });

  it('same key + other body → 422', async () => {
    const c = await ctx();
    const key = randomUUID();
    await runIdempotent(c, req(key), async () => ({ status: 200, body: null }));
    const err = await runIdempotent(c, req(key, { a: 2 }), async () => ({
      status: 200,
      body: null,
    })).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(422);
  });

  it('a key still processing → 409', async () => {
    const c = await ctx();
    const key = randomUUID();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = runIdempotent(c, req(key), async () => {
      await gate;
      return { status: 200, body: 'done' };
    });
    await new Promise((r) => setTimeout(r, 100));
    const err = await runIdempotent(c, req(key), async () => ({
      status: 200,
      body: 'again',
    })).catch((e) => e);
    expect(err.status).toBe(409);
    release();
    expect((await slow).body).toBe('done');
  });

  it('missing or non-UUID key → 400', async () => {
    const c = await ctx();
    for (const key of [null, 'abc']) {
      const err = await runIdempotent(c, req(key), async () => ({ status: 200, body: null })).catch(
        (e) => e,
      );
      expect(err.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    }
  });

  it('a 4xx business error is stored and replayed; an unexpected error releases the key', async () => {
    const c = await ctx();
    const k1 = randomUUID();
    const fail = async () => {
      throw new AppError('PHONE_TAKEN', 'x');
    };
    await expect(runIdempotent(c, req(k1), fail)).rejects.toThrow(AppError);
    expect(
      await runIdempotent(c, req(k1), async () => ({ status: 200, body: 'no' })),
    ).toMatchObject({
      status: 409,
      replayed: true,
    });

    const k2 = randomUUID();
    await expect(
      runIdempotent(c, req(k2), async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(
      await runIdempotent(c, req(k2), async () => ({ status: 200, body: 'ok' })),
    ).toMatchObject({
      body: 'ok',
      replayed: false,
    });
  });

  it('the business write rolls back with the key when the operation fails', async () => {
    const c = await ctx();
    await expect(
      runIdempotent(c, req(randomUUID()), async (tx) => {
        await tx
          .insert(schema.settings)
          .values({ key: 'qr_display_ttl_min', value: 5, createdAt: T0, updatedAt: T0 });
        throw new Error('boom');
      }),
    ).rejects.toThrow();
    expect((await getSettings(c.db)).qr_display_ttl_min).toBe(15);
  });

  it('keys are scoped per actor and expire after 24h', async () => {
    const c = await ctx();
    const key = randomUUID();
    await runIdempotent(c, req(key), async () => ({ status: 200, body: 1 }));
    const other = await runIdempotent(
      c,
      { ...req(key), actorScope: 'account:other', body: { b: 1 } },
      async () => ({
        status: 200,
        body: 2,
      }),
    );
    expect(other.replayed).toBe(false);
    const later = await runIdempotent(
      await ctx(new Date(T0.getTime() + IDEMPOTENCY_TTL_MS)),
      req(key, { c: 1 }),
      async () => ({
        status: 200,
        body: 3,
      }),
    );
    expect(later).toMatchObject({ body: 3, replayed: false });
  });
});

describe('settings', () => {
  it('defaults come from the SRS; updates are validated and audited', async () => {
    const c = await ctx();
    expect(await getSettings(c.db)).toEqual({
      cash_variance_threshold: 20_000,
      pending_session_timeout_min: 10,
      qr_display_ttl_min: 15,
      guest_void_window_sec: 60,
    });
    await c.db.transaction((tx) =>
      updateSetting(tx, c, SYSTEM_ACTOR, 'cash_variance_threshold', 50_000),
    );
    expect((await getSettings(c.db)).cash_variance_threshold).toBe(50_000);
    const { items } = await listAudit(c.db, { action: 'SETTING_UPDATE' });
    expect(items[0]).toMatchObject({ before: { value: 20_000 }, after: { value: 50_000 } });

    for (const bad of [1.5, -1, '100', null]) {
      await expect(
        c.db.transaction((tx) =>
          updateSetting(tx, c, SYSTEM_ACTOR, 'cash_variance_threshold', bad),
        ),
      ).rejects.toThrow(AppError);
    }
    await expect(
      c.db.transaction((tx) => updateSetting(tx, c, SYSTEM_ACTOR, 'unknown', 1)),
    ).rejects.toThrow(AppError);
  });
});
