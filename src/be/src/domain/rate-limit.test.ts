import { describe, expect, it } from 'vitest';
import { RATE_LIMITS, RateLimiter } from './rate-limit';

const t0 = 1_700_000_000_000;

describe('RateLimiter (REQ-NFR-15)', () => {
  it('limits follow the SRS', () => {
    expect(RATE_LIMITS).toEqual({
      guestWrite: { limit: 60, windowMs: 60_000 },
      account: { limit: 120, windowMs: 60_000 },
      anonymousPerIp: { limit: 600, windowMs: 60_000 },
      loginPerAccount: { limit: 10, windowMs: 60_000 },
      loginPerIp: { limit: 60, windowMs: 60_000 },
      webhook: { limit: 100, windowMs: 60_000 },
    });
  });

  it('allows up to the limit, then blocks with Retry-After', () => {
    const rl = new RateLimiter({ limit: 3, windowMs: 60_000 });
    expect(rl.hit('a', t0).allowed).toBe(true);
    expect(rl.hit('a', t0).allowed).toBe(true);
    expect(rl.hit('a', t0).allowed).toBe(true);
    const blocked = rl.hit('a', t0);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(blocked.retryAfterSec).toBeLessThanOrEqual(20);
  });

  it('keys are independent — no shared IP bucket for different devices (AC-28)', () => {
    const rl = new RateLimiter(RATE_LIMITS.guestWrite);
    // 100 devices behind one public IP, 40 orders/minute in total.
    for (let i = 0; i < 40; i++)
      expect(rl.hit(`device-${i % 100}`, t0 + i * 1500).allowed).toBe(true);
  });

  it('refills over time (sustained rate = limit per window)', () => {
    const rl = new RateLimiter({ limit: 60, windowMs: 60_000 });
    for (let i = 0; i < 60; i++) rl.hit('d', t0);
    expect(rl.hit('d', t0).allowed).toBe(false);
    expect(rl.hit('d', t0 + 1000).allowed).toBe(true);
    expect(rl.hit('d', t0 + 1000).allowed).toBe(false);
  });

  it('forgets idle keys so memory stays bounded', () => {
    const rl = new RateLimiter({ limit: 5, windowMs: 60_000 });
    for (let i = 0; i < 1000; i++) rl.hit(`k${i}`, t0);
    rl.sweep(t0 + 61_000);
    expect(rl.size).toBe(0);
  });
});
