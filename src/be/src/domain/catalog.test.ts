import { describe, expect, it } from 'vitest';
import {
  MAX_PRICE_VND,
  cleanName,
  isValidPrice,
  lineTotal,
  optionGroupWarnings,
  parseVnd,
  unitPrice,
  validateOptionGroupConfig,
  validateSelection,
  type SelectionGroup,
} from './catalog';

describe('prices are integer VND (INV-01)', () => {
  it.each([0, 1, 29_000, MAX_PRICE_VND])('accepts %d', (v) => expect(isValidPrice(v)).toBe(true));
  it.each([29_000.5, -1, MAX_PRICE_VND + 1, Number.NaN, Infinity, '29000', null])(
    'rejects %j',
    (v) => expect(isValidPrice(v)).toBe(false),
  );

  it.each([
    ['29000', 29_000],
    ['29.000', 29_000],
    ['29,000', 29_000],
    ['29 000', 29_000],
    ['1.250.000', 1_250_000],
    [' 35000 ', 35_000],
    ['35.000đ', 35_000],
    ['35000 VND', 35_000],
    ['0', 0],
  ])('parses %j → %d', (input, expected) => expect(parseVnd(input)).toBe(expected));

  it.each(['29000.5', '29,5', '29.00', '29k', '-5000', '', 'abc', '2.9000', '1,2345'])(
    'rejects %j',
    (input) => expect(parseVnd(input)).toBeNull(),
  );
});

describe('names', () => {
  it('trims and collapses spaces', () => expect(cleanName('  Cà   phê  sữa ')).toBe('Cà phê sữa'));
  it('rejects empty and too long', () => {
    expect(cleanName('   ')).toBeNull();
    expect(cleanName('a'.repeat(81))).toBeNull();
  });
});

describe('option group config (REQ-PRD-04, UIUX O-05)', () => {
  const ok = (isRequired: boolean, minSelect: number, maxSelect: number) =>
    validateOptionGroupConfig({ isRequired, minSelect, maxSelect });

  it('accepts typical groups', () => {
    expect(ok(true, 1, 1)).toBeNull(); // Mức đường
    expect(ok(false, 0, 3)).toBeNull(); // Topping
    expect(ok(true, 2, 3)).toBeNull();
  });
  it('rejects min > max, max < 1, negative min', () => {
    expect(ok(false, 0, 0)).not.toBeNull();
    expect(ok(true, 3, 2)).not.toBeNull();
    expect(ok(false, -1, 2)).not.toBeNull();
  });
  it('required ⇔ min ≥ 1', () => {
    expect(ok(true, 0, 2)).toMatch(/bắt buộc/);
    expect(ok(false, 1, 2)).not.toBeNull();
  });
  it('warns when max exceeds the options or required options are out of stock', () => {
    expect(
      optionGroupWarnings({ isRequired: false, minSelect: 0, maxSelect: 3 }, 2, 2),
    ).toHaveLength(1);
    expect(
      optionGroupWarnings({ isRequired: true, minSelect: 1, maxSelect: 1 }, 3, 0),
    ).toHaveLength(1);
    expect(optionGroupWarnings({ isRequired: true, minSelect: 1, maxSelect: 1 }, 3, 3)).toEqual([]);
    expect(
      optionGroupWarnings({ isRequired: false, minSelect: 0, maxSelect: 1 }, 0, 0),
    ).toHaveLength(1);
  });
});

describe('selection min/max (REQ-PRD-04, RoleQA Sprint 2 boundaries)', () => {
  const mods = (prefix: string, n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `${prefix}${i}`,
      name: `${prefix}${i}`,
      isAvailable: true,
    }));
  const group = (min: number, max: number, n = 5): SelectionGroup => ({
    id: 'g',
    name: 'Topping',
    isRequired: min > 0,
    minSelect: min,
    maxSelect: max,
    modifiers: mods('t', n),
  });
  const pick = (n: number) => Array.from({ length: n }, (_, i) => `t${i}`);

  it('min-1 rejected, min and max accepted, max+1 rejected', () => {
    const g = group(2, 4);
    expect(validateSelection([g], pick(1))).toEqual([
      { code: 'TOO_FEW', group: 'Topping', min: 2 },
    ]);
    expect(validateSelection([g], pick(2))).toEqual([]);
    expect(validateSelection([g], pick(4))).toEqual([]);
    expect(validateSelection([g], pick(5))).toEqual([
      { code: 'TOO_MANY', group: 'Topping', max: 4 },
    ]);
  });

  it('required group with nothing chosen is rejected', () => {
    expect(validateSelection([group(1, 1)], [])).toEqual([
      { code: 'TOO_FEW', group: 'Topping', min: 1 },
    ]);
  });

  it('optional group may be empty', () => expect(validateSelection([group(0, 3)], [])).toEqual([]));

  it('modifiers outside the product groups, duplicates and out-of-stock ones are rejected', () => {
    const g = group(0, 3);
    g.modifiers[1]!.isAvailable = false;
    expect(validateSelection([g], ['x'])).toEqual([{ code: 'UNKNOWN_MODIFIER', modifierId: 'x' }]);
    expect(validateSelection([g], ['t0', 't0'])).toEqual([{ code: 'DUPLICATE', group: 'Topping' }]);
    expect(validateSelection([g], ['t1'])).toEqual([
      { code: 'MODIFIER_UNAVAILABLE', group: 'Topping', modifier: 't1' },
    ]);
  });

  it('checks every group independently', () => {
    const sugar: SelectionGroup = {
      ...group(1, 1, 3),
      id: 's',
      name: 'Mức đường',
      modifiers: mods('s', 3),
    };
    const topping = group(0, 2);
    expect(validateSelection([sugar, topping], ['s0', 't0', 't1'])).toEqual([]);
    expect(validateSelection([sugar, topping], ['t0'])).toEqual([
      { code: 'TOO_FEW', group: 'Mức đường', min: 1 },
    ]);
  });
});

describe('price formula (REQ-PRD-03, 05)', () => {
  it('variant + Σ delta, delta 0 allowed, many modifiers', () => {
    expect(unitPrice(29_000, [])).toBe(29_000);
    expect(unitPrice(29_000, [0, 0])).toBe(29_000);
    expect(unitPrice(29_000, [8_000, 8_000, 12_000])).toBe(57_000);
  });
  it('× qty: 1, large', () => {
    expect(lineTotal(57_000, 1)).toBe(57_000);
    expect(lineTotal(57_000, 100)).toBe(5_700_000);
  });
  it('rejects non-integer money and qty', () => {
    expect(() => unitPrice(29_000.5, [])).toThrow();
    expect(() => unitPrice(29_000, [0.5])).toThrow();
    expect(() => lineTotal(1000, 0)).toThrow();
    expect(() => lineTotal(1000, 1.5)).toThrow();
  });
});
