/** GTIN check digit (EAN-8, UPC-A, EAN-13, GTIN-14) - mirrors the backend validator. */
export function isValidGtin(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Serbian PIB: 9 digits with ISO 7064 MOD 11,10 check digit - mirrors the backend validator. */
export function isValidPib(pib: string): boolean {
  if (!/^\d{9}$/.test(pib)) return false;
  let product = 10;
  for (let i = 0; i < 8; i++) {
    let sum = (Number(pib[i]) + product) % 10;
    if (sum === 0) sum = 10;
    product = (2 * sum) % 11;
  }
  return (11 - product) % 10 === Number(pib[8]);
}

/** Parses "1.234,56" or "1234.56" into a number; empty -> null; invalid -> NaN. */
export function parseDecimal(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') return input;
  const s = input.trim().replace(/\s/g, '');
  if (!s) return null;
  const normalised = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  return /^-?\d+(\.\d+)?$/.test(normalised) ? Number(normalised) : NaN;
}
