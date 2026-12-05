/** UIUX §1.3: thousands separator ".", no decimals, unit "đ" (REQ-NFR-27). */
export function formatVnd(value: number): string {
  const sign = value < 0 ? '−' : '';
  return `${sign}${Math.abs(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')} đ`;
}

/** Digits typed in a price box → integer VND (INV-01), or null when empty/invalid. */
export function parseMoneyInput(text: string): number | null {
  const digits = text.replace(/[.\s,đ]/g, '');
  if (!/^\d{1,8}$/.test(digits)) return null;
  return Number(digits);
}

/** Shows the number grouped while typing: "29000" → "29.000". */
export function groupDigits(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
