import { describe, expect, it } from 'vitest';
import { categoryOptions, type Category } from './catalog';

const cat = (id: string, parentId: string | null, name: string, nameEn: string | null = null): Category => ({
  id,
  parentId,
  name,
  nameEn,
  slug: id,
  description: null,
  imageUrl: null,
  sortOrder: 0,
  isActive: true,
  _count: { products: 0, attributeDefinitions: 0 },
  brands: [],
});

describe('categoryOptions', () => {
  const cats = [cat('wg', null, 'Bela tehnika', 'White goods'), cat('fr', 'wg', 'Frižideri', 'Refrigerators'), cat('tv', null, 'Televizori')];

  it('orders children directly under their parent with depth', () => {
    const out = categoryOptions(cats, 'sr');
    expect(out.map((o) => [o.id, o.depth])).toEqual([
      ['wg', 0],
      ['fr', 1],
      ['tv', 0],
    ]);
  });

  it('uses English names when available and falls back to Serbian', () => {
    const out = categoryOptions(cats, 'en');
    expect(out.map((o) => o.label)).toEqual(['White goods', 'Refrigerators', 'Televizori']);
  });

  it('can exclude a category and its subtree (prevents choosing itself as parent)', () => {
    expect(categoryOptions(cats, 'sr', 'wg').map((o) => o.id)).toEqual(['tv']);
  });
});
