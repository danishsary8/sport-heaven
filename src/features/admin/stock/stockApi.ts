import { isApiError } from '../../../lib/api';
import { post } from '../api';

export const stockUpdates = [['stock'], ['overview'], ['reorder'], ['products'], ['product']];

export function stockError(error: unknown) {
  return isApiError(error) ? error.message : 'Something went wrong.';
}

// The server records each batch independently. Keep confirmed sizes out of retries.
const batchSize = 500;

export async function restock(body: { branchId: string; lines: { variantId: string; qty: number }[]; note?: string }) {
  const total = { sizes: 0, units: 0 };
  for (let i = 0; i < body.lines.length; i += batchSize) {
    try {
      const r = await post<{ sizes: number; units: number }>('/v1/admin/stock/restock', { ...body, lines: body.lines.slice(i, i + batchSize) });
      total.sizes += r.sizes;
      total.units += r.units;
    } catch (e) {
      if (total.sizes === 0) throw e;
      // Returning a partial result also refreshes stock for the committed batches.
      return { ...total, confirmed: body.lines.slice(0, i).map((line) => line.variantId) };
    }
  }
  return { ...total, confirmed: null };
}
export const usd = (n: number) => (n < 0 ? '-' : '') + '$' + (Math.abs(n) / 100).toFixed(2);
