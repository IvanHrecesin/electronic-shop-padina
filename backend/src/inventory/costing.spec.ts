import { describe, expect, it } from 'vitest';
import { netUnitCost, normaliseSerials, weightedAverageCost } from './costing';

describe('netUnitCost', () => {
  it('applies the line discount', () => {
    expect(netUnitCost('50000', 10).toString()).toBe('45000');
    expect(netUnitCost('333.33', '3.5').toString()).toBe('321.6635');
    expect(netUnitCost(100).toString()).toBe('100');
  });
});

describe('weightedAverageCost', () => {
  it('averages existing stock with the incoming receipt', () => {
    // 2 pcs @ 40.000 + 3 pcs @ 45.000 = 215.000 / 5 = 43.000
    expect(weightedAverageCost(2, '40000', 3, '45000').toString()).toBe('43000');
  });
  it('uses the incoming cost when there is no stock', () => {
    expect(weightedAverageCost(0, '40000', 1, '45000').toString()).toBe('45000');
    expect(weightedAverageCost(-1, '40000', 1, '45000').toString()).toBe('45000');
  });
  it('keeps 4 decimal places', () => {
    expect(weightedAverageCost(1, '10', 2, '11').toString()).toBe('10.6667');
  });
  it('rejects non-positive quantities', () => {
    expect(() => weightedAverageCost(1, 1, 0, 1)).toThrow();
  });
});

describe('normaliseSerials', () => {
  it('trims, uppercases and reports duplicates', () => {
    const r = normaliseSerials([' sn-001 ', 'SN-002', '', 'sn-001']);
    expect(r.serials).toEqual(['SN-001', 'SN-002']);
    expect(r.duplicates).toEqual(['SN-001']);
  });
});
