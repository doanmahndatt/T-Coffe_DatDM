import { vnCalendarDate } from '@tcoffee/be/domain';
import { logger } from '@tcoffee/be/infra/logger';
import { getDb } from '@tcoffee/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Liveness + readiness probe used by Docker healthcheck, Cloudflare checks and Sprint 0 acceptance.
 * Exposes no business data.
 */
export async function GET() {
  const now = new Date();
  let db: 'ok' | 'error' = 'ok';
  try {
    const { sql } = getDb();
    await sql`select 1`;
  } catch (err) {
    db = 'error';
    logger.error({ err }, 'health: database unreachable');
  }

  const body = {
    status: db === 'ok' ? 'ok' : 'degraded',
    env: process.env.APP_ENV ?? 'local',
    version: process.env.APP_VERSION ?? 'dev',
    serverTimeZone: process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    nowUtc: now.toISOString(),
    vnCalendarDate: vnCalendarDate(now),
    db,
  };
  return Response.json(body, {
    status: db === 'ok' ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
