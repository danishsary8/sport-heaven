import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth';

export interface CreditEntry {
  id: number;
  deltaCents: number;
  reason: 'rma' | 'admin' | 'order_spend' | 'order_restore';
  label: string;
  note: string | null;
  orderNumber: string | null;
  createdAt: string;
}
export interface StoreCredit {
  balanceCents: number;
  history: CreditEntry[];
}

/** The signed-in customer's store credit (members only). */
export function useStoreCredit() {
  const { status } = useAuth();
  return useQuery({
    queryKey: ['me', 'credit'],
    queryFn: ({ signal }) => apiFetch<StoreCredit>('/v1/me/credit', { signal }),
    enabled: status === 'member',
  });
}

/** Credit an order would use: all of it, up to the total. */
export const creditFor = (balanceCents: number, totalCents: number) => Math.max(0, Math.min(balanceCents, totalCents));
