import { eq } from 'drizzle-orm';
import { schema } from '@tcoffee/db';
import { parseSettingValue, resolveSettings, type Settings } from '../domain/settings';
import { writeAudit, type Actor } from './audit';
import type { Ctx, Executor, Tx } from './context';
import { AppError } from './errors';

export async function getSettings(db: Executor): Promise<Settings> {
  const rows = await db
    .select({ key: schema.settings.key, value: schema.settings.value })
    .from(schema.settings);
  return resolveSettings(rows);
}

/** O-17: OWNER changes one setting; the change is audited (UIUX O-17, INV-06). */
export async function updateSetting(tx: Tx, ctx: Ctx, actor: Actor, key: string, value: unknown) {
  const parsed = parseSettingValue(key, value);
  if (!parsed.ok) throw new AppError('VALIDATION', 'Giá trị cài đặt không hợp lệ.', { field: key });
  const before = (await getSettings(tx))[parsed.key];
  await tx
    .insert(schema.settings)
    .values({ key: parsed.key, value: parsed.value, createdAt: ctx.now, updatedAt: ctx.now })
    .onConflictDoUpdate({
      target: schema.settings.key,
      set: { value: parsed.value, updatedAt: ctx.now },
    });
  await writeAudit(
    tx,
    actor,
    {
      action: 'SETTING_UPDATE',
      entityType: 'setting',
      entityId: parsed.key,
      before: { value: before },
      after: { value: parsed.value },
    },
    ctx.now,
  );
  const [row] = await tx.select().from(schema.settings).where(eq(schema.settings.key, parsed.key));
  return { key: parsed.key, value: row!.value };
}
