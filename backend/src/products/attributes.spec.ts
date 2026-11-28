import { describe, expect, it } from 'vitest';
import {
  AttributeDefinitionLike,
  AttributeValidationError,
  buildAttributeRows,
  categoryChain,
  categoryDescendants,
} from './attributes';

const defs: AttributeDefinitionLike[] = [
  { id: 'cap', code: 'capacity_l', categoryId: 'fridge', dataType: 'NUMBER', options: null, isRequired: true },
  { id: 'nf', code: 'no_frost', categoryId: 'fridge', dataType: 'BOOLEAN', options: null, isRequired: false },
  { id: 'ec', code: 'energy_class', categoryId: 'fridge', dataType: 'SELECT', options: ['A', 'B', 'C'], isRequired: false },
  { id: 'col', code: 'color', categoryId: 'fridge', dataType: 'TEXT', options: null, isRequired: false },
];

describe('buildAttributeRows', () => {
  it('converts typed values and skips empty ones', () => {
    const rows = buildAttributeRows(defs, [
      { definitionId: 'cap', value: '350,5' },
      { definitionId: 'nf', value: true },
      { definitionId: 'ec', value: 'B' },
      { definitionId: 'col', value: '  ' },
    ]);
    expect(rows).toHaveLength(3);
    expect(rows[0].valueNumber?.toString()).toBe('350.5');
    expect(rows[1].valueBoolean).toBe(true);
    expect(rows[2].valueText).toBe('B');
  });

  it('reports required, type and option errors together', () => {
    try {
      buildAttributeRows(defs, [
        { definitionId: 'nf', value: 'maybe' },
        { definitionId: 'ec', value: 'Z' },
        { definitionId: 'unknown', value: 1 },
      ]);
      expect.fail('should throw');
    } catch (e) {
      expect(e).toBeInstanceOf(AttributeValidationError);
      const codes = (e as AttributeValidationError).errors.map((x) => `${x.code}:${x.error}`);
      expect(codes).toEqual(
        expect.arrayContaining(['unknown:unknownAttribute', 'capacity_l:required', 'no_frost:notBoolean', 'energy_class:invalidOption']),
      );
    }
  });
});

describe('category tree helpers', () => {
  const cats = [
    { id: 'root', parentId: null },
    { id: 'cooling', parentId: 'root' },
    { id: 'fridge', parentId: 'cooling' },
    { id: 'tv', parentId: null },
  ];
  it('returns ancestor chain', () => {
    expect(categoryChain('fridge', cats)).toEqual(['fridge', 'cooling', 'root']);
  });
  it('returns descendants', () => {
    expect(categoryDescendants('root', cats).sort()).toEqual(['cooling', 'fridge', 'root']);
    expect(categoryDescendants('tv', cats)).toEqual(['tv']);
  });
  it('is safe against cycles', () => {
    expect(categoryChain('a', [{ id: 'a', parentId: 'b' }, { id: 'b', parentId: 'a' }])).toEqual(['a', 'b']);
  });
});
