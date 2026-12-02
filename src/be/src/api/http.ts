import { DEVICE_TTL_MS, type SessionClaims } from '../infra/session-token';

export const SESSION_COOKIE = 'tc_session';
export const DEVICE_COOKIE = 'tc_device';

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      const v = part.slice(i + 1).trim();
      try {
        return decodeURIComponent(v);
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Local dev runs over plain http; staging/production are behind Cloudflare (https). */
const secure = () => (process.env.APP_ENV ?? 'local') !== 'local';

function cookie(name: string, value: string, maxAgeSec: number): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, maxAgeSec)}`,
  ];
  if (secure()) parts.push('Secure');
  return parts.join('; ');
}

export function sessionCookie(token: string, claims: SessionClaims, now: Date): string {
  return cookie(SESSION_COOKIE, token, Math.floor((claims.exp - now.getTime()) / 1000));
}

export const clearSessionCookie = () => cookie(SESSION_COOKIE, '', 0);

export const deviceCookie = (token: string) =>
  cookie(DEVICE_COOKIE, token, Math.floor(DEVICE_TTL_MS / 1000));

/** Behind Cloudflare Tunnel the real client IP is in CF-Connecting-IP (REQ-NFR-15). */
export function clientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  );
}
