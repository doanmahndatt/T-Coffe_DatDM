import { TZDate } from '@date-fns/tz';
import { addDays, format, parseISO } from 'date-fns';

/** SRS §2, REQ-NFR-40: the shop runs on Vietnam time; the server runs on UTC. */
export const SHOP_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Business date as `YYYY-MM-DD` (PostgreSQL DATE). */
export type BusinessDate = string;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Vietnam calendar date (00:00 → 23:59 VN) of an instant. */
export function vnCalendarDate(instant: Date): BusinessDate {
  return format(new TZDate(instant, SHOP_TIME_ZONE), 'yyyy-MM-dd');
}

/**
 * INV-09: a shift's business date = VN calendar date of `opened_at`.
 * Orders, bills, refunds take the business date of the shift that contains them, never `now()`.
 */
export function businessDateForShiftOpenedAt(openedAt: Date): BusinessDate {
  return vnCalendarDate(openedAt);
}

/** UTC instant of 00:00 VN at the start of a VN calendar date. */
export function vnDayStart(date: BusinessDate): Date {
  assertBusinessDate(date);
  const d = parseISO(date);
  return new Date(
    new TZDate(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, SHOP_TIME_ZONE).getTime(),
  );
}

/** UTC instant of 00:00 VN on the day after `businessDate` — the automatic sale-lock moment (REQ-SHF-04). */
export function saleLockInstant(businessDate: BusinessDate): Date {
  assertBusinessDate(businessDate);
  return vnDayStart(format(addDays(parseISO(businessDate), 1), 'yyyy-MM-dd'));
}

/** REQ-SHF-04: an OPEN shift whose business date is before today (VN) must be locked immediately. */
export function shouldAutoLock(shiftBusinessDate: BusinessDate, now: Date): boolean {
  return now.getTime() >= saleLockInstant(shiftBusinessDate).getTime();
}

export function assertBusinessDate(value: string): asserts value is BusinessDate {
  if (!ISO_DATE.test(value)) throw new Error(`Invalid business date: ${value}`);
}
