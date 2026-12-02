const VN = 'Asia/Ho_Chi_Minh';

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VN,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/** Always shown in Vietnam time, whatever the phone's own time zone. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return dateTime.format(new Date(iso));
}

/** Today's VN calendar date as YYYY-MM-DD (for date filters). */
export function vnToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: VN }).format(new Date());
}
