import { useEffect } from 'react';

/**
 * Work queues (reviews waiting, open returns, orders by status, sizes to count) lose rows as staff handle
 * them, so a later page can empty while earlier pages still have rows. Rather than say "all caught up",
 * go to the last page that still has rows. Returns true while that move is pending, so the screen can show
 * its loading state instead of a false empty one.
 */
export function useStepBack(answer: { rows: number; total: number } | undefined, page: number, pageSize: number, go: (page: number) => void): boolean {
  const last = Math.max(1, Math.ceil((answer?.total ?? 0) / pageSize));
  const stepping = !!answer && answer.rows === 0 && page > 1 && last < page;
  useEffect(() => {
    if (stepping) go(last);
    // `go` is a fresh closure each render; the move depends only on these values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepping, last]);
  return stepping;
}
