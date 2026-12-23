import { observeLoad } from './observeLoad';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api';
import { createQueryClient } from './queryClient';

afterEach(() => vi.useRealTimers());

it('recovers from a cold catalog gateway without a manual retry', async () => {
  vi.useFakeTimers();
  const client = createQueryClient();
  let calls = 0;
  const result = client.fetchQuery({
    queryKey: ['catalog', 'home', 'km'],
    queryFn: async () => {
      if (++calls < 5) throw new ApiError('network', 503, 'Starting');
      return 'ready';
    },
  });
  await vi.advanceTimersByTimeAsync(15_000);
  expect(await result).toBe('ready');
  expect(calls).toBe(5);
  client.clear();
});

it('stops retrying an unavailable catalog and fails fast on a missing product', async () => {
  const client = createQueryClient();
  const retry = client.getQueryDefaults(['catalog', 'product', 'boots']).retry;
  if (typeof retry !== 'function') throw new Error('Missing catalog retry policy');
  expect(retry(0, new ApiError('not_found', 404, 'Missing'))).toBe(false);
  expect(retry(6, new ApiError('network', 502, 'Unavailable'))).toBe(false);
  expect(retry(1, new ApiError('timeout', 0, 'Timeout'))).toBe(false);
});

it('respects temporary rate limits on catalog reads only', async () => {
  vi.useFakeTimers();
  const client = createQueryClient();
  const limit = new ApiError('network', 429, 'Busy', undefined, 12000);
  const queryFn = vi.fn().mockRejectedValueOnce(limit).mockResolvedValue('ok');
  const result = client.fetchQuery({ queryKey: ['catalog', 'products'], queryFn });
  await vi.advanceTimersByTimeAsync(11999);
  expect(queryFn).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(await result).toBe('ok');
  await expect(client.fetchQuery({ queryKey: ['cart'], queryFn: async () => { throw limit; } })).rejects.toBe(limit);
  client.clear();
});

it('keeps recovering through a 30-second rate-limited cold start', async () => {
  vi.useFakeTimers();
  const client = createQueryClient();
  const start = Date.now();
  const attempts: number[] = [];
  const result = client.fetchQuery({
    queryKey: ['catalog', 'product', 'boots', 'en'],
    queryFn: async () => {
      attempts.push(Date.now() - start);
      if (Date.now() - start < 30_000) throw new ApiError('network', 429, 'Starting');
      return 'ready';
    },
  });
  await vi.advanceTimersByTimeAsync(35_000);
  expect(await result).toBe('ready');
  expect(attempts).toEqual([0, 5000, 15000, 35000]);
  client.clear();
});

it('reports just the first catalog outcome without product identifiers', async () => {
  const client = createQueryClient();
  const send = vi.fn();
  observeLoad(client, send);
  for (const key of ['menu', 'product', 'products']) {
    await client.fetchQuery({ queryKey: ['catalog', key, 'private-slug', 'km'], queryFn: async () => ({}) });
  }
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith({ page: 'product', lang: 'km', ms: expect.any(Number), retries: 0, failed: false });
});
