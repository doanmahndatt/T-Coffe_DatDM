import { and, desc, eq, gte, lt, lte, type SQL } from 'drizzle-orm';
import { schema } from '@tcoffee/db';
import { saleLockInstant, vnDayStart, type BusinessDate } from '../domain/business-date';
import type { Executor, Tx } from './context';

export type ActorType = 'ACCOUNT' | 'GUEST_DEVICE' | 'BAR_DEVICE' | 'SYSTEM';

export interface Actor {
  type: ActorType;
  /** NULL only for SYSTEM. */
  id: string | null;
}

export const SYSTEM_ACTOR: Actor = { type: 'SYSTEM', id: null };

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}

/**
 * INV-06 / REQ-LOG-01: write the audit row in the SAME transaction as the change it describes.
 * The signature only accepts a transaction, so a mutation cannot log outside its own transaction.
 */
export async function writeAudit(
  tx: Tx,
  actor: Actor,
  entry: AuditEntry,
  now: Date,
): Promise<void> {
  await tx.insert(schema.auditLogs).values({
    actorType: actor.type,
    actorId: actor.id,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    beforeJson: entry.before ?? null,
    afterJson: entry.after ?? null,
    createdAt: now,
  });
}

export interface AuditFilter {
  actorType?: ActorType;
  actorId?: string;
  action?: string;
  /** Inclusive VN dates (REQ-LOG-04). Audit rows have no shift, so the VN calendar date of `created_at` is used. */
  fromDate?: BusinessDate;
  toDate?: BusinessDate;
  /** Keyset pagination: rows with id < cursor. */
  cursor?: number;
  limit?: number;
}

/** REQ-LOG-04: read-only listing for OWNER, newest first, with the actor's display name. */
export async function listAudit(db: Executor, filter: AuditFilter) {
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
  const where: SQL[] = [];
  if (filter.actorType) where.push(eq(schema.auditLogs.actorType, filter.actorType));
  if (filter.actorId) where.push(eq(schema.auditLogs.actorId, filter.actorId));
  if (filter.action) where.push(eq(schema.auditLogs.action, filter.action));
  if (filter.fromDate) where.push(gte(schema.auditLogs.createdAt, vnDayStart(filter.fromDate)));
  if (filter.toDate) where.push(lt(schema.auditLogs.createdAt, saleLockInstant(filter.toDate)));
  if (filter.cursor) where.push(lte(schema.auditLogs.id, filter.cursor - 1));

  const rows = await db
    .select({
      id: schema.auditLogs.id,
      actorType: schema.auditLogs.actorType,
      actorId: schema.auditLogs.actorId,
      actorName: schema.accounts.fullName,
      action: schema.auditLogs.action,
      entityType: schema.auditLogs.entityType,
      entityId: schema.auditLogs.entityId,
      before: schema.auditLogs.beforeJson,
      after: schema.auditLogs.afterJson,
      createdAt: schema.auditLogs.createdAt,
    })
    .from(schema.auditLogs)
    .leftJoin(
      schema.accounts,
      and(
        eq(schema.auditLogs.actorType, 'ACCOUNT'),
        eq(schema.auditLogs.actorId, schema.accounts.id),
      ),
    )
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(schema.auditLogs.id))
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  return { items: page, nextCursor: rows.length > limit ? page[page.length - 1]!.id : null };
}
