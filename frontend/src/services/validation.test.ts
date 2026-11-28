import { describe, expect, it } from 'vitest';
import { isValidGtin, isValidPib, parseDecimal } from './validation';

describe('isValidPib', () => {
  it('matches the backend MOD 11,10 rule', () => {
    expect(isValidPib('100000008')).toBe(true);
    expect(isValidPib('100000016')).toBe(true);
    expect(isValidPib('100000009')).toBe(false);
    expect(isValidPib('12345678')).toBe(false);
  });
});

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
