import type { OrderStatus } from '../types';

export function statusTone(s: OrderStatus): 'neutral' | 'good' | 'warn' | 'bad' | 'info' {
  if (s === 'cancelled' || s === 'expired') return 'neutral';
  if (s === 'pending_payment' || s === 'awaiting_pickup_payment') return 'warn';
  if (s === 'delivered' || s === 'completed') return 'good';
  return 'info';
}

/** Mirrors the backend status machine (orders/statusMachine.ts); the server still checks every change. */
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['confirmed', 'printing'],
  awaiting_pickup_payment: ['ready_for_pickup'],
  confirmed: ['printing', 'ready_for_pickup', 'out_for_delivery'],
  printing: ['ready_for_pickup', 'out_for_delivery'],
  ready_for_pickup: ['completed'],
  out_for_delivery: ['delivered'],
  delivered: ['completed'],
  expired: ['confirmed', 'printing'],
  completed: [],
  cancelled: [],
};
const NEEDS_PAYMENT: OrderStatus[] = ['confirmed', 'printing', 'out_for_delivery', 'delivered', 'completed'];

interface MovableOrder {
  status: OrderStatus;
  paymentStatus: 'unpaid' | 'paid' | 'refunded';
  fulfillment: 'delivery' | 'pickup';
}

/**
 * The status buttons staff may press now, with the same guards as the backend's assertStaffTransition:
 * expired orders belong to the payment clock, paid-only steps wait for payment, and pickup and delivery
 * steps only show for that kind of order.
 */
export function staffMoves(o: MovableOrder): OrderStatus[] {
  if (o.status === 'expired') return [];
  return NEXT[o.status].filter((to) => {
    if (NEEDS_PAYMENT.includes(to) && o.paymentStatus !== 'paid') return false;
    if (to === 'ready_for_pickup') return o.fulfillment === 'pickup' && (o.paymentStatus === 'paid' || o.status === 'awaiting_pickup_payment');
    if (to === 'out_for_delivery') return o.fulfillment === 'delivery';
    return true;
  });
}
