import type { ProductDetail } from '../api';

export const HISTORY_KEY = 'sport.recentProducts.v1';
type Preview = Pick<ProductDetail, 'slug' | 'name' | 'imageUrl'> & { category?: string; brandSlug?: string };

export function readHistory(): Preview[] {
  try {
    const items: unknown = JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? '[]');
    if (!Array.isArray(items)) return [];
    return items.filter((item): item is Preview =>
      item && typeof item.slug === 'string' && /^[a-z0-9-]+$/.test(item.slug) &&
      typeof item.name === 'string' && (item.imageUrl === null || typeof item.imageUrl === 'string')
    ).slice(0, 5);
  } catch {
    return [];
  }
}
