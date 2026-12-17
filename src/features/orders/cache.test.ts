import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { invalidateOrder } from './cache';

it.each(['placed', 'settled', 'checked', 'method'] as const)('refreshes stock only for inventory changes (%s)', async (change) => {
  const client = new QueryClient();
  const keys = [['catalog', 'product', 'boots'], ['catalog', 'home'], ['me', 'wishlist', 'member']];
  for (const key of keys) client.setQueryData(key, {});
  await invalidateOrder(client, 'A', change);
  for (const key of keys) expect(client.getQueryState(key)?.isInvalidated).toBe(change === 'placed' || change === 'settled');
  client.clear();
});
