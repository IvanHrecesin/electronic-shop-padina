import { describe, expect, it } from 'vitest';
import { formatters, toNumber } from './useFormat';

describe('formatters', () => {
  it('formats RSD amounts from Decimal strings in Serbian locale', () => {
    const f = formatters('sr');
    const out = f.money('59999.5');
    expect(out).toMatch(/59\.999,50/);
    expect(out).toMatch(/RSD|дин|din/);
  });

  it('formats dates in Europe/Belgrade time zone', () => {
    const f = formatters('sr');
    // 23:30 UTC on 31 Dec is already 1 Jan in Belgrade (UTC+1)
    expect(f.date('2026-12-31T23:30:00Z')).toMatch(/01\.\s?01\.\s?2027/);
  });

  it('handles nullish values', () => {
    expect(formatters('en').money(null)).toBe('—');
    expect(toNumber(undefined)).toBe(0);
    expect(toNumber('12.5')).toBe(12.5);
  });
});
