import { useState } from 'react';
import { useAuth } from '../../lib/auth';
import { useCart } from '../cart/api';
import type { ProductSummary } from './api';
import { readHistory } from './product/history';
import { useSaved, useWishlist } from './product/wishlist';
import type { Preferences } from './recommendations';

// Observe the header and hearts' existing requests without initiating new requests.
// Freeze interests per visit so saving or adding an item never moves the card under the pointer.
export function usePreferences(products: ProductSummary[]): Preferences | undefined {
  const { user, status } = useAuth();
  const { saved } = useSaved();
  const bag = useCart(false);
  const list = useWishlist(false);
  const [snapshot, setSnapshot] = useState<{ owner?: string; preferences: Preferences }>();
  if (status === 'loading') return;
  if (snapshot && snapshot.owner === user?.id) return snapshot.preferences;
  if (bag.isPending || (user && list.isPending)) return;

  const recent = readHistory();
  const interests: Preferences['interests'] = recent.map(({ category, brandSlug }) => ({ category, brandSlug }));
  const exclude = new Set(recent.map((p) => p.slug));
  for (const item of saved) {
    if (!user || item.pending) exclude.add(item.slug);
  }
  const favorites = user ? list.data?.products ?? [] : saved.map((item) => products.find((p) => p.slug === item.slug));
  for (const p of favorites) {
    if (!p) continue;
    exclude.add(p.slug);
    interests.push({ category: p.category, brandSlug: p.brand.slug });
  }
  for (const line of bag.data?.cart.lines ?? []) exclude.add(line.productSlug);
  const preferences = { interests, exclude };
  setSnapshot({ owner: user?.id, preferences });
  return preferences;
}
