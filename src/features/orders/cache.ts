import type { QueryClient } from '@tanstack/react-query';

import { refreshProductSummaries } from '../catalog/cache';

export const orderKey = (number: string) => ['order', number] as const;

type Change = 'placed' | 'settled' | 'method' | 'checked';

/** Keep the shop and member views in sync without evicting unrelated orders. */
export function invalidateOrder(qc: QueryClient, number: string, change: Change) {
  // A manual check already refreshed the active detail. Refresh only its other copies.
  const detail = change === 'checked' ? { type: 'inactive' as const } : {};
  const updates: Promise<unknown>[] = [
    qc.invalidateQueries({ queryKey: orderKey(number), ...detail }),
    qc.invalidateQueries({ queryKey: ['me', 'order', number], ...detail }),
    qc.invalidateQueries({ queryKey: ['me', 'orders'] }),
  ];
  if (change !== 'method') {
    updates.push(
      qc.invalidateQueries({ queryKey: ['me', 'credit'] }),
      qc.invalidateQueries({ queryKey: ['me', 'loyalty'] }),
    );
  }
  if (change === 'placed' || change === 'settled') updates.push(refreshProductSummaries(qc));
  if (change === 'placed') {
    updates.push(
      qc.invalidateQueries({ queryKey: ['cart'] }),
      // The submitted bag is gone. Don't request another quote while leaving checkout.
      qc.invalidateQueries({ queryKey: ['checkout', 'quote'], refetchType: 'none' }),
    );
  }
  return Promise.all(updates);
}
