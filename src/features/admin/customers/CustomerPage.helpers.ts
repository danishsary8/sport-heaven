import type { AdminUser } from '../types';

export interface CustomerProfile {
  user: AdminUser & { createdAt: string; preferredBootSize?: string | null; preferredJerseySize?: string | null };
  stats: {
    grossPaymentCents?: number;
    netPaymentCents?: number;
    creditIssuedCents?: number;
    orders: number; paidOrders: number; spendCents: number; refundedCents: number; averageCents: number; firstOrderAt: string | null; lastOrderAt: string | null; wishlist: number;
  };
  loyalty: { points: number; lifetimeSpendCents: number; tier: string };
  ledger: { id: number; delta: number; reason: string; note: string | null; orderNumber: string | null; createdAt: string }[];
  orders: { number: string; status: string; paymentStatus: string; paymentMethod: string; fulfillment: string; totalCents: number; items: number; guest: boolean; createdAt: string }[];
  returns: { number: string; status: string; resolution: string; refundCents: number; orderNumber: string; createdAt: string }[];
  addresses: { id: string; label: string; recipientName: string; phone: string; street: string; landmark: string | null; province: string; isDefault: boolean }[];
  notes: { id: string; body: string; pinned: boolean; authorId: string | null; author: string | null; createdAt: string }[];
}

/** A short, honest label for how valuable and how recent a customer is. */
export function customerBadges(p: Pick<CustomerProfile, 'stats' | 'loyalty'>, now = Date.now()): string[] {
  const out: string[] = [];
  if (p.stats.paidOrders === 0) out.push('No paid orders yet');
  else if (p.stats.paidOrders === 1) out.push('First-time buyer');
  else if (p.stats.paidOrders >= 5) out.push('Regular');
  if (p.stats.lastOrderAt && now - new Date(p.stats.lastOrderAt).getTime() > 180 * 86_400_000) out.push('Not seen in 6 months');
  if (p.stats.refundedCents > 0) out.push('Has refunds');
  return out;
}
