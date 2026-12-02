/**
 * REQ-NFR-15: rate limits that are NOT keyed on IP for guests and staff — the whole shop shares
 * one public IP. In-memory token buckets are enough: one Node process (SRS §10.2, no Redis).
 */
export const RATE_LIMITS = {
  guestWrite: { limit: 60, windowMs: 60_000 },
  account: { limit: 120, windowMs: 60_000 },
  anonymousPerIp: { limit: 600, windowMs: 60_000 },
  loginPerAccount: { limit: 10, windowMs: 60_000 },
  loginPerIp: { limit: 60, windowMs: 60_000 },
  webhook: { limit: 100, windowMs: 60_000 },
} as const;

export interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

interface Bucket {
  tokens: number;
  updatedAt: number;
}

/** Token bucket: capacity = limit, refills `limit` tokens per `windowMs`. */
export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly config: RateLimitConfig) {}

  hit(key: string, nowMs: number): { allowed: boolean; retryAfterSec: number } {
    const { limit, windowMs } = this.config;
    const ratePerMs = limit / windowMs;
    const prev = this.buckets.get(key);
    const tokens = prev
      ? Math.min(limit, prev.tokens + (nowMs - prev.updatedAt) * ratePerMs)
      : limit;
    if (tokens >= 1) {
      this.buckets.set(key, { tokens: tokens - 1, updatedAt: nowMs });
      return { allowed: true, retryAfterSec: 0 };
    }
    this.buckets.set(key, { tokens, updatedAt: nowMs });
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((1 - tokens) / ratePerMs / 1000)),
    };
  }

  /** Drop buckets that have fully refilled; call periodically. */
  sweep(nowMs: number): void {
    for (const [key, b] of this.buckets) {
      if (nowMs - b.updatedAt >= this.config.windowMs) this.buckets.delete(key);
    }
  }

  get size(): number {
    return this.buckets.size;
  }
}
