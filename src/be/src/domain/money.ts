/**
 * INV-01: money is an integer number of VND. No float, no Decimal, at any layer.
 * If a division is ever needed, floor exactly once at that step.
 */
export type Vnd = number;

export function isVnd(value: unknown): value is Vnd {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function assertVnd(value: unknown, field = 'amount'): asserts value is Vnd {
  if (!isVnd(value))
    throw new RangeError(`INV-01: ${field} must be an integer VND, got ${String(value)}`);
}

export function assertNonNegativeVnd(value: unknown, field = 'amount'): asserts value is Vnd {
  assertVnd(value, field);
  if (value < 0) throw new RangeError(`INV-01: ${field} must be ≥ 0, got ${value}`);
}

/** Vietnamese display format, e.g. 85000 → "85.000 đ" (REQ-NFR-27). */
export function formatVnd(value: Vnd): string {
  assertVnd(value);
  const sign = value < 0 ? '-' : '';
  const digits = Math.abs(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${digits} đ`;
}
