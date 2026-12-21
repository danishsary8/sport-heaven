import { QueryClient } from '@tanstack/react-query';
import { isApiError } from '../lib/api';

/** Retries only failures worth retrying (connection, 5xx, busy) with a separate policy for public catalog reads. */
export function createQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (count, error) => count < 2 && (!isApiError(error) || error.status === 0 || error.status >= 500),
      },
      mutations: { retry: false },
    },
  });

  // A sleeping origin may return several immediate gateway errors before it
  // accepts requests. Use React Query's cancellable backoff (1, 2, 4, 8, 16, 30s).
  for (const key of ['home', 'menu', 'products', 'product', 'collection', 'filters']) {
    client.setQueryDefaults(['catalog', key], {
      retryDelay: (count, error) => {
        const delay = Math.min(1000 * 2 ** count, 30_000);
        if (!isApiError(error)) return delay;
        // Space out rate-limited reads across a cold start instead of using
        // the entire retry budget in the first 15 seconds.
        const backoff = error.status === 429 ? Math.min(5000 * 2 ** count, 30_000) : delay;
        return Math.max(backoff, error.retryAfterMs ?? 0);
      },
      retry: (count, error) => {
        if (!isApiError(error)) return count < 2;
        if ((error.retryAfterMs ?? 0) > 60_000) return false;
        if (error.status === 429) return count < 4;
        if (error.code === 'timeout') return count < 1;
        if ([0, 502, 503, 504].includes(error.status)) return count < 6;
        return error.status >= 500 && count < 2;
      },
    });
  }
  return client;
}
