import type { QueryClient } from '@tanstack/react-query';

import { refreshProductSummaries } from '../catalog/cache';

export const orderKey = (number: string) => ['order', number] as const;

type Change = 'placed' | 'settled' | 'method' | 'checked';

/** Keep the shop and member views in sync without evicting unrelated orders. */
export function invalidateOrder(qc: QueryClient, number: string, change: Change) {
  // A manual check already refreshed the active detail. Refresh only its other copies.
  const detail = change === 'checked' ? { type: 'inactive' as const } : {};
  // A terminal payment poll already has the answer. Keep its cache stale for the
  // next visit without waiting for a second bank request before navigation.
  const settled = change === 'settled';
  const updates: Promise<unknown>[] = [
    qc.invalidateQueries({
      queryKey: orderKey(number),
      ...detail,
      predicate: (query) => !settled || query.queryKey[2] !== 'payment-status',
    }),
    qc.invalidateQueries({ queryKey: ['me', 'order', number], ...detail }),
    qc.invalidateQueries({ queryKey: ['me', 'orders'] }),
  ];
  if (settled) updates.push(qc.invalidateQueries({ queryKey: [...orderKey(number), 'payment-status'], refetchType: 'none' }));
  if (change !== 'method') {
    updates.push(
      qc.invalidateQueries({ queryKey: ['me', 'credit'] }),
      qc.invalidateQueries({ queryKey: ['me', 'loyalty'] }),
    );
  }
  if (change === 'placed' || change === 'settled') updates.push(refreshProductSummaries(qc, 'inventory'));
  if (change === 'placed') {
    updates.push(
      qc.invalidateQueries({ queryKey: ['cart'] }),
      // The submitted bag is gone. Don't request another quote while leaving checkout.
      qc.invalidateQueries({ queryKey: ['checkout', 'quote'], refetchType: 'none' }),
    );
  }
  return Promise.all(updates);
}
