import type { ProductSummary } from './api';

type Interest = { category?: string; brandSlug?: string };
export type Preferences = { interests: Interest[]; exclude: Set<string> };

/** Preserve the catalog's ordering on ties. Only product pages have a relevant fallback. */
export function recommend(products: ProductSummary[], preferences: Preferences, current?: ProductSummary) {
  const seen = new Set(preferences.exclude);
  if (current) seen.add(current.slug);
  const ranked = [];
  for (const product of products) {
    if (seen.has(product.slug) || product.availability === 'out') continue;
    seen.add(product.slug);
    let score = 0;
    for (const interest of preferences.interests) {
      if (interest.category !== product.category) continue;
      score += interest.brandSlug === product.brand.slug ? 3 : 1;
    }
    if (score || current) ranked.push({ product, score });
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, 4).map(({ product }) => product);
}
