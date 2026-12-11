import type { OrderStatus } from '../types';

export function statusTone(s: OrderStatus): 'neutral' | 'good' | 'warn' | 'bad' | 'info' {
  if (s === 'cancelled' || s === 'expired') return 'neutral';
  if (s === 'pending_payment' || s === 'awaiting_pickup_payment') return 'warn';
  if (s === 'delivered' || s === 'completed') return 'good';
  return 'info';
}
