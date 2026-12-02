import { and, eq } from 'drizzle-orm';
import { schema } from '@tcoffee/db';
import {
  IDEMPOTENCY_TTL_MS,
  decideIdempotency,
  hashRequest,
  isValidIdempotencyKey,
} from '../domain/idempotency';
import type { Ctx, Tx } from './context';
import { AppError } from './errors';

export interface IdempotentResult {
  status: number;
  body: unknown;
}

export interface IdempotentRequest {
  /** e.g. `account:<uuid>`, `guest:<device_id>` — keys are unique per actor (INV-08). */
  actorScope: string;
  key: string | null;
  method: string;
  endpoint: string;
  body: unknown;
}

/**
 * INV-08: same key + same hash → stored response; same key + other hash → 422; still running → 409.
 * The business change and the COMPLETED marker commit in ONE transaction, so a crash cannot leave
 * a change applied but the key retryable. Expected business errors (AppError 4xx) are stored too,
 * so a retry gets the same answer; unexpected errors release the key so the client can retry.
 */
export async function runIdempotent(
  ctx: Ctx,
  req: IdempotentRequest,
  operation: (tx: Tx) => Promise<IdempotentResult>,
): Promise<IdempotentResult & { replayed: boolean }> {
  if (!req.key || !isValidIdempotencyKey(req.key)) {
    throw new AppError('IDEMPOTENCY_KEY_REQUIRED', 'Thiếu hoặc sai header Idempotency-Key (UUID).');
  }
  const { db, now } = ctx;
  const key = req.key.toLowerCase();
  const requestHash = hashRequest(req.method, req.endpoint, req.body);
  const pk = and(
    eq(schema.idempotencyKeys.actorScope, req.actorScope),
    eq(schema.idempotencyKeys.key, key),
  );

  // Claim the key. ON CONFLICT DO NOTHING keeps two concurrent requests from both proceeding.
  const claimed = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(schema.idempotencyKeys).where(pk).for('update');
    const decision = decideIdempotency(existing ?? null, requestHash, now);
    if (decision === 'mismatch') {
      throw new AppError('IDEMPOTENCY_MISMATCH', 'Idempotency-Key đã dùng cho một yêu cầu khác.');
    }
    if (decision === 'in_progress') {
      throw new AppError('IDEMPOTENCY_IN_PROGRESS', 'Yêu cầu này đang được xử lý, vui lòng chờ.');
    }
    if (decision === 'replay') {
      return { replay: { status: existing!.responseStatus ?? 200, body: existing!.response } };
    }
    const row = {
      actorScope: req.actorScope,
      key,
      endpoint: req.endpoint,
      requestHash,
      status: 'PROCESSING' as const,
      responseStatus: null,
      response: null,
      createdAt: now,
      expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
    };
    if (existing) {
      await tx.update(schema.idempotencyKeys).set(row).where(pk); // expired → reuse
    } else {
      const inserted = await tx
        .insert(schema.idempotencyKeys)
        .values(row)
        .onConflictDoNothing()
        .returning({ key: schema.idempotencyKeys.key });
      if (inserted.length === 0) {
        throw new AppError('IDEMPOTENCY_IN_PROGRESS', 'Yêu cầu này đang được xử lý, vui lòng chờ.');
      }
    }
    return { replay: null };
  });
  if (claimed.replay) return { ...claimed.replay, replayed: true };

  const complete = (tx: Tx, result: IdempotentResult) =>
    tx
      .update(schema.idempotencyKeys)
      .set({ status: 'COMPLETED', responseStatus: result.status, response: result.body ?? null })
      .where(pk);

  try {
    const result = await db.transaction(async (tx) => {
      const r = await operation(tx);
      await complete(tx, r);
      return r;
    });
    return { ...result, replayed: false };
  } catch (err) {
    if (err instanceof AppError && err.status < 500) {
      const result = { status: err.status, body: err.toBody() };
      await db.transaction((tx) => complete(tx, result));
      throw err;
    }
    await db.delete(schema.idempotencyKeys).where(pk);
    throw err;
  }
}
