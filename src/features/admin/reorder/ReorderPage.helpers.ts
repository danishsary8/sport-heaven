export interface ReorderItem {
  variantId: string;
  productId: string;
  name: string;
  slug: string;
  brand: string | null;
  size: string;
  sku: string;
  available: number;
  sold: number;
  shortage?: number;
  demand?: number;
  perDay: number;
  daysLeft: number | null;
  suggested: number;
}

export function runsOutThisWeek(item: Pick<ReorderItem, 'available' | 'daysLeft'>) {
  return item.available > 0 && item.daysLeft !== null && item.daysLeft <= 7;
}

/** How urgent a size is, as a word and a colour (never colour alone). */
export function urgency(i: Pick<ReorderItem, 'available' | 'daysLeft' | 'sold'>): { label: string; tone: 'bad' | 'warn' | 'neutral' } {
  if (i.available === 0) return { label: i.sold > 0 ? 'Sold out, selling' : 'Sold out', tone: 'bad' };
  if (runsOutThisWeek(i)) return { label: `${i.daysLeft} day${i.daysLeft === 1 ? '' : 's'} left`, tone: 'bad' };
  if (i.daysLeft !== null && i.daysLeft <= 21) return { label: `${i.daysLeft} days left`, tone: 'warn' };
  return { label: i.sold > 0 ? 'Low' : 'Low, not selling', tone: 'neutral' };
}
