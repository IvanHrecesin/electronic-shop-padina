import { describe, expect, it } from 'vitest';
import { definedOnly, isValidGtin, isValidPib, slugify } from './utils';

describe('slugify', () => {
  it('transliterates Serbian Latin characters', () => {
    expect(slugify('Frižideri i zamrzivači')).toBe('frizideri-i-zamrzivaci');
    expect(slugify('Šporeti & Rerne')).toBe('sporeti-rerne');
    expect(slugify('Đakonija')).toBe('djakonija');
  });
});

describe('isValidGtin', () => {
  it('accepts valid EAN-13 and EAN-8 codes', () => {
    expect(isValidGtin('4006381333931')).toBe(true);
    expect(isValidGtin('8600043003505')).toBe(true);
    expect(isValidGtin('96385074')).toBe(true);
  });
  it('rejects wrong check digit, length or characters', () => {
    expect(isValidGtin('4006381333932')).toBe(false);
    expect(isValidGtin('12345')).toBe(false);
    expect(isValidGtin('40063813339AB')).toBe(false);
  });
});

describe('isValidPib', () => {
  it('validates the MOD 11,10 check digit', () => {
    expect(isValidPib('100000008')).toBe(true);
    expect(isValidPib('100000016')).toBe(true);
    expect(isValidPib('100000009')).toBe(false);
    expect(isValidPib('12345678')).toBe(false);
  });
});

describe('definedOnly', () => {
  it('drops undefined but keeps null', () => {
    expect(definedOnly({ a: 1, b: undefined, c: null })).toEqual({ a: 1, c: null });
  });
});
