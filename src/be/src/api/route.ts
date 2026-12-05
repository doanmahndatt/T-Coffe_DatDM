import { getDb, type Db } from '@tcoffee/db';
import { isPinLockRequired } from '../domain/auth';
import { RATE_LIMITS, RateLimiter } from '../domain/rate-limit';
import { can, type Permission } from '../domain/rbac';
import { logger } from '../infra/logger';
import { signSession, verifySession, type SessionClaims } from '../infra/session-token';
import type { Actor } from '../services/audit';
import { accountActor, authenticate, needsCredentialSetup } from '../services/auth';
import type { Ctx, Tx } from '../services/context';
import { AppError } from '../services/errors';
import { runIdempotent, type IdempotentResult } from '../services/idempotency';
import {
  SESSION_COOKIE,
  clearSessionCookie,
  clientIp,
  deviceCookie,
  readCookie,
  sessionCookie,
} from './http';

type AccountRow = Awaited<ReturnType<typeof authenticate>>;

/** Overridable for tests: DB and clock. Production uses the process pool and the real clock. */
const runtime: { db: () => Db; now: () => Date } = { db: () => getDb().db, now: () => new Date() };
export function configureApi(overrides: Partial<typeof runtime>): void {
  Object.assign(runtime, overrides);
}

export const limiters = {
  account: new RateLimiter(RATE_LIMITS.account),
  anonymousPerIp: new RateLimiter(RATE_LIMITS.anonymousPerIp),
  loginPerAccount: new RateLimiter(RATE_LIMITS.loginPerAccount),
  loginPerIp: new RateLimiter(RATE_LIMITS.loginPerIp),
};
export function resetLimiters(): void {
  for (const l of Object.values(limiters)) l.sweep(Number.POSITIVE_INFINITY);
}

function rateLimit(limiter: RateLimiter, key: string, now: Date): void {
  const r = limiter.hit(key, now.getTime());
  if (!r.allowed) {
    throw new AppError('RATE_LIMITED', 'Thao tác quá nhanh, vui lòng thử lại sau ít phút.', {
      retryAfterSec: r.retryAfterSec,
    });
  }
}

export interface ApiResult {
  status?: number;
  body?: unknown;
  /** New session to put in the cookie, or 'clear' to log out. */
  session?: SessionClaims | 'clear';
  deviceToken?: string;
  /** Binary response (local media driver) instead of JSON. */
  raw?: Uint8Array;
  contentType?: string;
}

export interface BaseRequest {
  request: Request;
  ctx: Ctx;
  params: Record<string, string>;
  ip: string;
  /** Parsed JSON body (`{}` for GET). */
  body: Record<string, unknown>;
  /** Call once per mutation: INV-08 idempotency scoped to the actor. */
  idempotent: (op: (tx: Tx) => Promise<IdempotentResult>) => Promise<ApiResult>;
}

export interface AccountRequest extends BaseRequest {
  account: AccountRow;
  claims: SessionClaims;
  actor: Actor;
}

interface CommonOptions {
  /** Requests that do not count as user activity (future SSE/polling) must not postpone the PIN lock. */
  passive?: boolean;
  /** The handler reads the request body itself (binary uploads); no JSON parsing. */
  rawBody?: boolean;
}

interface PublicOptions extends CommonOptions {
  auth: 'none';
  /** Login endpoints use the stricter login limiter on the IP. */
  loginLimit?: boolean;
}

interface AccountOptions extends CommonOptions {
  auth: 'account';
  /** RBAC row of SRS 3.2; absent = any active account. */
  permission?: Permission;
  /** Allowed before the first-login setup is finished (REQ-ACC-06). */
  allowDuringSetup?: boolean;
  /** Cash and shift endpoints: refused after 15 idle minutes until PIN unlock (SRS 3.3). */
  pinGuard?: boolean;
}

/** Next.js 15 passes `params` as a Promise, which resolves to undefined on routes without segments. */
type RouteContext = { params: Promise<Record<string, string | string[]> | undefined> };
export type RouteHandler = (request: Request, context?: RouteContext) => Promise<Response>;

const jsonHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

async function parseBody(request: Request): Promise<Record<string, unknown>> {
  if (request.method === 'GET' || request.method === 'HEAD') return {};
  const text = await request.text();
  if (!text) return {};
  // A JSON content type forces a CORS preflight for cross-site callers (CSRF defence with SameSite=Lax).
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new AppError('VALIDATION', 'Yêu cầu phải gửi dạng JSON.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AppError('VALIDATION', 'Dữ liệu gửi lên không hợp lệ.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new AppError('VALIDATION', 'Dữ liệu gửi lên không hợp lệ.');
  }
  return parsed as Record<string, unknown>;
}

async function toResponse(req: Request, result: ApiResult, now: Date): Promise<Response> {
  const headers = new Headers(jsonHeaders);
  if (result.session === 'clear') headers.append('Set-Cookie', clearSessionCookie(req));
  else if (result.session)
    headers.append(
      'Set-Cookie',
      sessionCookie(req, await signSession(result.session), result.session, now),
    );
  if (result.deviceToken) headers.append('Set-Cookie', deviceCookie(req, result.deviceToken));
  const status = result.status ?? 200;
  if (result.raw) {
    headers.set('Content-Type', result.contentType ?? 'application/octet-stream');
    return new Response(result.raw as Uint8Array<ArrayBuffer>, { status, headers });
  }
  return new Response(status === 204 ? null : JSON.stringify(result.body ?? null), {
    status,
    headers,
  });
}

function errorResponse(req: Request, err: unknown, requestPath: string): Response {
  if (err instanceof AppError) {
    const headers = new Headers(jsonHeaders);
    if (err.code === 'UNAUTHENTICATED' || err.code === 'PASSWORD_REQUIRED')
      headers.append('Set-Cookie', clearSessionCookie(req));
    if (typeof err.details.retryAfterSec === 'number')
      headers.set('Retry-After', String(err.details.retryAfterSec));
    return new Response(JSON.stringify(err.toBody()), { status: err.status, headers });
  }
  logger.error({ err, path: requestPath }, 'unhandled API error');
  return new Response(
    JSON.stringify({ error: { code: 'INTERNAL', message: 'Có lỗi xảy ra, vui lòng thử lại.' } }),
    {
      status: 500,
      headers: jsonHeaders,
    },
  );
}

async function resolveParams(context?: RouteContext): Promise<Record<string, string>> {
  const raw = (context ? await context.params : undefined) ?? {};
  return Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v.join('/') : v]),
  );
}

function idempotentFor(
  request: Request,
  ctx: Ctx,
  actorScope: string,
  body: Record<string, unknown>,
) {
  let used = false;
  return async (op: (tx: Tx) => Promise<IdempotentResult>): Promise<ApiResult> => {
    if (used) throw new Error('idempotent() called twice in one request');
    used = true;
    const r = await runIdempotent(
      ctx,
      {
        actorScope,
        key: request.headers.get('idempotency-key'),
        method: request.method,
        endpoint: new URL(request.url).pathname,
        body,
      },
      op,
    );
    return { status: r.status, body: r.body };
  };
}

/** Thin route wrapper: parse → authenticate → RBAC → rate limit → handler → cookies/errors. */
export function defineRoute(
  options: PublicOptions,
  handler: (r: BaseRequest) => Promise<ApiResult>,
): RouteHandler;
export function defineRoute(
  options: AccountOptions,
  handler: (r: AccountRequest) => Promise<ApiResult>,
): RouteHandler;
export function defineRoute(
  options: PublicOptions | AccountOptions,
  handler: ((r: BaseRequest) => Promise<ApiResult>) | ((r: AccountRequest) => Promise<ApiResult>),
): RouteHandler {
  return async (request, context) => {
    const now = runtime.now();
    const ctx: Ctx = { db: runtime.db(), now };
    const ip = clientIp(request);
    const path = new URL(request.url).pathname;
    try {
      if (options.auth === 'none') {
        rateLimit(options.loginLimit ? limiters.loginPerIp : limiters.anonymousPerIp, ip, now);
        const body = options.rawBody ? {} : await parseBody(request);
        const r: BaseRequest = {
          request,
          ctx,
          params: await resolveParams(context),
          ip,
          body,
          idempotent: idempotentFor(request, ctx, `ip:${ip}`, body),
        };
        return await toResponse(
          request,
          await (handler as (r: BaseRequest) => Promise<ApiResult>)(r),
          now,
        );
      }

      const token = readCookie(request, SESSION_COOKIE);
      const claims = token ? await verifySession(token, now) : null;
      if (!claims) throw new AppError('UNAUTHENTICATED', 'Vui lòng đăng nhập.');
      const account = await authenticate(ctx, claims);
      rateLimit(limiters.account, account.id, now);
      if (!options.allowDuringSetup && needsCredentialSetup(account)) {
        throw new AppError(
          'CREDENTIALS_CHANGE_REQUIRED',
          'Vui lòng đổi mật khẩu tạm và đặt PIN trước.',
        );
      }
      if (options.permission && !can(account.role, options.permission)) {
        throw new AppError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.');
      }
      const locked = isPinLockRequired(new Date(claims.la), now);
      if (locked && options.pinGuard) {
        throw new AppError('PIN_REQUIRED', 'Đã lâu không thao tác. Nhập PIN để tiếp tục.');
      }
      const body = options.rawBody ? {} : await parseBody(request);
      const r: AccountRequest = {
        request,
        ctx,
        params: await resolveParams(context),
        ip,
        body,
        account,
        claims,
        actor: accountActor(account.id),
        idempotent: idempotentFor(request, ctx, `account:${account.id}`, body),
      };
      const result = await (handler as (r: AccountRequest) => Promise<ApiResult>)(r);
      // Activity postpones the PIN lock — but never once it is already due, or any call would unlock it.
      if (result.session === undefined && !options.passive && !locked) {
        result.session = { ...claims, la: now.getTime() };
      }
      return await toResponse(request, result, now);
    } catch (err) {
      return errorResponse(request, err, path);
    }
  };
}

export function loginRateLimit(accountKey: string, now: Date): void {
  rateLimit(limiters.loginPerAccount, accountKey, now);
}
