import { describe, expect, it } from 'vitest';
import { assertNonNegativeVnd, assertVnd, formatVnd, isVnd } from './money';

describe('INV-01 money is integer VND', () => {
  it.each([0, 1, 85_000, 499_000_000, -30_000])('accepts %d', (v) => {
    expect(isVnd(v)).toBe(true);
  });
  it.each([29000.5, Number.NaN, Infinity, '85000', null, 2 ** 53])('rejects %s', (v) => {
    expect(isVnd(v)).toBe(false);
    expect(() => assertVnd(v)).toThrow(RangeError);
  });
  it('rejects negative where a non-negative amount is required', () => {
    expect(() => assertNonNegativeVnd(-1)).toThrow(RangeError);
  });
});

describe('formatVnd (REQ-NFR-27)', () => {
  it.each([
    [0, '0 đ'],
    [1, '1 đ'],
    [85_000, '85.000 đ'],
    [2_280_000, '2.280.000 đ'],
    [-20_000, '-20.000 đ'],
  ])('%d → %s', (v, expected) => {
    expect(formatVnd(v)).toBe(expected);
  });
});
