import { apiFetch, isApiError } from '../../../lib/api';
import { readSaved, save } from './savedItems';

export async function transfer(id: string, signal: AbortSignal) {
  for (const item of readSaved(id).filter((p) => p.pending).reverse()) {
    if (signal.aborted) break;
    try {
      await apiFetch(`/v1/me/wishlist/${encodeURIComponent(item.slug)}`, { method: 'PUT', signal });
      save(id, { slug: item.slug, price: item.price }, true);
    } catch (error) {
      if (isApiError(error) && error.status === 404) save(id, item, false);
      else throw error;
    }
  }
}
