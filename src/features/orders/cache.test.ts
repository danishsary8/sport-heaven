import { QueryClient, QueryObserver } from '@tanstack/react-query';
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

it('keeps unrelated active catalog queries fresh after checkout', async () => {
  const client = new QueryClient();
  const reads: string[] = [];
  const unsubscribe = ['menu', 'collection', 'suggest', 'questions', 'reviews', 'print-options', 'products', 'filters', 'product', 'home'].map((kind) =>
    new QueryObserver(client, {
      queryKey: ['catalog', kind, 'en'],
      initialData: {},
      staleTime: 30_000,
      queryFn: async () => { reads.push(kind); return {}; },
    }).subscribe(() => {}),
  );
  try {
    await invalidateOrder(client, 'A', 'placed');
    expect(reads.sort()).toEqual(['filters', 'home', 'product', 'products']);
  } finally {
    unsubscribe.forEach((stop) => stop());
    client.clear();
  }
});
