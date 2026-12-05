/**
 * Pure catalog rules — SRS v1.3 §5.1 (REQ-PRD-03…06), INV-01. No DB, no clock.
 */

/** Upper bound for one price, far above any drink; protects against typos like an extra 000. */
export const MAX_PRICE_VND = 10_000_000;
export const MAX_NAME_LENGTH = 80;
export const MAX_DESCRIPTION_LENGTH = 300;
/** REQ-PRD-03: a product without sizes gets exactly one default variant with this name. */
export const DEFAULT_VARIANT_NAME = 'Mặc định';

/** INV-01: a price is a non-negative integer VND. */
export function isValidPrice(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_PRICE_VND
  );
}

/**
 * Parse a price typed by a person: `29000`, `29.000`, `29,000`, `29 000`. Separators must group
 * exactly three digits, so `29000.5` or `29,5` are rejected instead of being read as decimals.
 */
export function parseVnd(input: string | number): number | null {
  if (typeof input === 'number') return isValidPrice(input) ? input : null;
  const s = input.trim().replace(/\s?(đ|₫|vnđ|vnd)$/i, '');
  if (!/^(\d{1,3}([.,  ]\d{3})+|\d+)$/.test(s)) return null;
  const n = Number(s.replace(/[.,  ]/g, ''));
  return isValidPrice(n) ? n : null;
}

/** Trimmed, single-spaced name; null when empty or too long. */
export function cleanName(input: string): string | null {
  const s = input.trim().replace(/\s+/g, ' ');
  return s.length > 0 && [...s].length <= MAX_NAME_LENGTH ? s : null;
}

export interface OptionGroupConfig {
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
}

/**
 * REQ-PRD-04 + UIUX O-05: min ≤ max, max ≥ 1, and "required" means min ≥ 1 (a required group
 * with min = 0 is a contradiction; an optional group with min ≥ 1 would be required in disguise).
 */
export function validateOptionGroupConfig(c: OptionGroupConfig): string | null {
  if (!Number.isInteger(c.minSelect) || !Number.isInteger(c.maxSelect))
    return 'Số lựa chọn phải là số nguyên.';
  if (c.minSelect < 0) return 'Số chọn tối thiểu không được âm.';
  if (c.maxSelect < 1) return 'Số chọn tối đa phải từ 1 trở lên.';
  if (c.minSelect > c.maxSelect) return 'Số chọn tối thiểu không được lớn hơn tối đa.';
  if (c.isRequired && c.minSelect < 1) return 'Nhóm bắt buộc cần chọn tối thiểu 1.';
  if (!c.isRequired && c.minSelect > 0)
    return 'Nhóm không bắt buộc thì số chọn tối thiểu phải là 0.';
  return null;
}

/** Non-blocking checks shown on O-05 (the group can be saved while its options are being added). */
export function optionGroupWarnings(
  c: OptionGroupConfig,
  activeModifiers: number,
  availableModifiers: number,
): string[] {
  const w: string[] = [];
  if (activeModifiers === 0) w.push('Nhóm chưa có tùy chọn nào.');
  else if (c.maxSelect > activeModifiers)
    w.push(`Tối đa ${c.maxSelect} nhưng nhóm chỉ có ${activeModifiers} tùy chọn.`);
  if (c.minSelect > availableModifiers) {
    w.push('Số tùy chọn còn hàng ít hơn số bắt buộc chọn: khách không gọi được món dùng nhóm này.');
  }
  return w;
}

export interface SelectionGroup extends OptionGroupConfig {
  id: string;
  name: string;
  /** Active modifiers of the group, with availability (REQ-PRD-06). */
  modifiers: { id: string; name: string; isAvailable: boolean }[];
}

export type SelectionError =
  | { code: 'UNKNOWN_MODIFIER'; modifierId: string }
  | { code: 'MODIFIER_UNAVAILABLE'; group: string; modifier: string }
  | { code: 'TOO_FEW'; group: string; min: number }
  | { code: 'TOO_MANY'; group: string; max: number }
  | { code: 'DUPLICATE'; group: string };

/**
 * REQ-PRD-04: the chosen modifiers must belong to the product's groups and respect each group's
 * min/max. A required group with nothing chosen fails as TOO_FEW.
 */
export function validateSelection(
  groups: SelectionGroup[],
  selectedModifierIds: string[],
): SelectionError[] {
  const errors: SelectionError[] = [];
  const owner = new Map<string, SelectionGroup>();
  for (const g of groups) for (const m of g.modifiers) owner.set(m.id, g);
  for (const id of selectedModifierIds)
    if (!owner.has(id)) errors.push({ code: 'UNKNOWN_MODIFIER', modifierId: id });
  for (const g of groups) {
    const chosen = selectedModifierIds.filter((id) => owner.get(id) === g);
    if (new Set(chosen).size !== chosen.length) errors.push({ code: 'DUPLICATE', group: g.name });
    for (const id of new Set(chosen)) {
      const m = g.modifiers.find((x) => x.id === id)!;
      if (!m.isAvailable)
        errors.push({ code: 'MODIFIER_UNAVAILABLE', group: g.name, modifier: m.name });
    }
    const n = new Set(chosen).size;
    if (n < g.minSelect) errors.push({ code: 'TOO_FEW', group: g.name, min: g.minSelect });
    if (n > g.maxSelect) errors.push({ code: 'TOO_MANY', group: g.name, max: g.maxSelect });
  }
  return errors;
}

/** REQ-PRD-03/05: unit price = variant price + Σ price_delta. Integer VND only (INV-01). */
export function unitPrice(variantPrice: number, priceDeltas: number[]): number {
  if (!isValidPrice(variantPrice)) throw new RangeError('variant price must be integer VND');
  let total = variantPrice;
  for (const d of priceDeltas) {
    if (!isValidPrice(d)) throw new RangeError('price_delta must be integer VND');
    total += d;
  }
  return total;
}

/** Line total = unit × qty (RoleQA Sprint 2: `(variant.price + Σ price_delta) × qty`). */
export function lineTotal(unit: number, qty: number): number {
  if (!Number.isSafeInteger(unit) || unit < 0) throw new RangeError('unit must be integer VND');
  if (!Number.isSafeInteger(qty) || qty < 1) throw new RangeError('qty must be a positive integer');
  const total = unit * qty;
  if (!Number.isSafeInteger(total)) throw new RangeError('total overflows');
  return total;
}
