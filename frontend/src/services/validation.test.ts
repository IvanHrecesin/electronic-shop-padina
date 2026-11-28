import { describe, expect, it } from 'vitest';
import { isValidGtin, parseDecimal } from './validation';

describe('isValidGtin', () => {
  it('validates check digits', () => {
    expect(isValidGtin('4006381333931')).toBe(true);
    expect(isValidGtin('8600043003505')).toBe(true);
    expect(isValidGtin('4006381333930')).toBe(false);
    expect(isValidGtin('abc')).toBe(false);
  });
});

describe('parseDecimal', () => {
  it('accepts Serbian and international notation', () => {
    expect(parseDecimal('1.234,56')).toBe(1234.56);
    expect(parseDecimal('1234.56')).toBe(1234.56);
    expect(parseDecimal('59 999')).toBe(59999);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('12a')).toBeNaN();
  });
});
