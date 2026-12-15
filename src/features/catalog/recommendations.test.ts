import { expect, it } from 'vitest';
import { product } from '../../test/fixtures';
import type { ProductSummary } from './api';
import { recommend } from './recommendations';

const card = (id: number, overrides: Partial<ProductSummary> = {}) => product(id, overrides) as ProductSummary;
const empty = { interests: [], exclude: new Set<string>() };

it('leaves the homepage unchanged without interests and preserves the API fallback on detail', () => {
  const products = [card(1), card(2), card(2), card(3, { availability: 'out' }), card(4)];
  expect(recommend(products, empty)).toEqual([]);
  expect(recommend(products, empty, card(1))).toEqual([card(2), card(4)]);
});

it('favors matching brands within a category and excludes unavailable and already known products', () => {
  const products = [
    card(1, { brand: { slug: 'adidas', name: 'Adidas' } }),
    card(2, { category: 'jerseys' }), card(3), card(4, { availability: 'out' }), card(5), card(5), card(6),
  ];
  const preferences = { interests: [{ category: 'boots', brandSlug: 'nike' }], exclude: new Set(['product-3']) };
  expect(recommend(products, preferences)).toEqual([card(5), card(6), products[0]]);
  expect(products[0]?.slug).toBe('product-1');
});

it('limits recommendations to four and keeps ranking ties stable', () => {
  const pool = [4, 1, 5, 2, 3].map((id) => card(id));
  expect(recommend(pool, { ...empty, interests: [{ category: 'boots' }] })).toEqual(pool.slice(0, 4));
});
