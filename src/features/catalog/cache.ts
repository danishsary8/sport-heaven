import type { QueryClient } from '@tanstack/react-query';

export const wishlistKey = ['me', 'wishlist'] as const;

const inventoryViews = new Set(['filters', 'home', 'product', 'products']);

/** Member wishlists also embed product summaries, including prices and availability. */
export function refreshProductSummaries(qc: QueryClient, scope: 'catalog' | 'inventory' = 'catalog') {
  return Promise.all([
    qc.invalidateQueries({
      queryKey: ['catalog'],
      predicate: ({ queryKey }) => scope === 'catalog' || inventoryViews.has(String(queryKey[1])),
    }),
    qc.invalidateQueries({ queryKey: wishlistKey }),
  ]);
}
