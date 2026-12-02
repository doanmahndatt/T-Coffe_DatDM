import { createHash } from 'node:crypto';

/** INV-08: one mechanism, table `idempotency_keys`, keyed by (actor_scope, key), TTL 24h. */
export const IDEMPOTENCY_TTL_MS = 24 * 3_600_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidIdempotencyKey(key: string): boolean {
  return UUID.test(key);
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, canonical((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/** SHA-256 of method + endpoint + body with object keys sorted, so key order does not matter. */
export function hashRequest(method: string, endpoint: string, body: unknown): string {
  const payload = JSON.stringify([method.toUpperCase(), endpoint, canonical(body ?? null)]);
  return createHash('sha256').update(payload).digest('hex');
}

export interface StoredIdempotency {
  requestHash: string;
  status: 'PROCESSING' | 'COMPLETED';
  expiresAt: Date;
}

export type IdempotencyDecision = 'proceed' | 'replay' | 'mismatch' | 'in_progress';

export function decideIdempotency(
  existing: StoredIdempotency | null,
  requestHash: string,
  now: Date,
): IdempotencyDecision {
  if (!existing || existing.expiresAt.getTime() <= now.getTime()) return 'proceed';
  if (existing.requestHash !== requestHash) return 'mismatch';
  if (existing.status === 'PROCESSING') return 'in_progress';
  return 'replay';
}
