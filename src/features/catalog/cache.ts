import type { QueryClient } from '@tanstack/react-query';

export const wishlistKey = ['me', 'wishlist'] as const;

/** Member wishlists also embed product summaries, including prices and availability. */
export function refreshProductSummaries(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['catalog'] }),
    qc.invalidateQueries({ queryKey: wishlistKey }),
  ]);
}
