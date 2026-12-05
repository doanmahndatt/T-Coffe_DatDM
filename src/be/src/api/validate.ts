import { z } from 'zod';
import { AppError } from '../services/errors';
import type { BaseRequest } from './route';

/** Zod → AppError VALIDATION naming the first bad field (UIUX: plain Vietnamese, no codes). */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const r = schema.safeParse(value);
  if (!r.success) {
    const field = r.error.issues[0]?.path.join('.');
    throw new AppError(
      'VALIDATION',
      'Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại.',
      field ? { field } : {},
    );
  }
  return r.data;
}

export const uuid = z.string().uuid();
export const text = (max: number) => z.string().max(max);

/** `[id]` route segment; anything that is not a UUID is simply "not found". */
export function idParam(r: BaseRequest, what: string, name = 'id'): string {
  const id = r.params[name];
  if (!id || !uuid.safeParse(id).success)
    throw new AppError('NOT_FOUND', `Không tìm thấy ${what}.`);
  return id;
}
