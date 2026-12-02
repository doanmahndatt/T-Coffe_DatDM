import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { AccountRole } from '../domain/rbac';

/** SRS 3.3: internal JWT lives 8 hours from login (not sliding). */
export const SESSION_TTL_MS = 8 * 3_600_000;
/** SRS 3.3: trusted-device token for PIN login, 30 days, renewed on use. */
export const DEVICE_TTL_MS = 30 * 24 * 3_600_000;

export interface SessionClaims {
  /** account id */
  sub: string;
  role: AccountRole;
  /** accounts.token_version at login — mismatch → 401 (REQ-ACC-03). */
  tv: number;
  /** must change temporary password / set PIN before anything else (REQ-ACC-06). */
  mcp: boolean;
  /** random id of this login, used for the PIN-unlock failure counter. */
  sid: string;
  /** last user activity, epoch ms — PIN lock after 15 min idle (SRS 3.3). */
  la: number;
  /** absolute expiry, epoch ms. */
  exp: number;
}

function secret(): Uint8Array {
  const value = process.env.AUTH_JWT_SECRET;
  if (!value || value.length < 32) throw new Error('AUTH_JWT_SECRET must be set (≥ 32 characters)');
  return new TextEncoder().encode(value);
}

export async function signSession(claims: SessionClaims): Promise<string> {
  const { exp, ...rest } = claims;
  return new SignJWT({ ...rest })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('t-coffee')
    .setAudience('internal')
    .setExpirationTime(Math.floor(exp / 1000))
    .sign(secret());
}

/** Returns null for any invalid, tampered or expired token. */
export async function verifySession(token: string, now: Date): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: 't-coffee',
      audience: 'internal',
      currentDate: now,
      algorithms: ['HS256'],
    });
    const p = payload as Record<string, unknown>;
    if (
      typeof p.sub !== 'string' ||
      (p.role !== 'OWNER' && p.role !== 'STAFF') ||
      typeof p.tv !== 'number' ||
      typeof p.mcp !== 'boolean' ||
      typeof p.sid !== 'string' ||
      typeof p.la !== 'number' ||
      typeof p.exp !== 'number'
    ) {
      return null;
    }
    return {
      sub: p.sub,
      role: p.role,
      tv: p.tv,
      mcp: p.mcp,
      sid: p.sid,
      la: p.la,
      exp: p.exp * 1000,
    };
  } catch {
    return null;
  }
}

export function newOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Only hashes of device tokens are stored (like passwords, but high-entropy so SHA-256 is enough). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
