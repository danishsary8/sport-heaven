import type { MyOrder } from './api';

// The API counts full elapsed days and includes the final day (see rma/rules.ts).
export function windowOpen(until: string, now: number): boolean {
  return now < Date.parse(until) + 86_400_000;
}

/** Items can be returned while the exchange window is open and something is still returnable. */
export function canReturn(order: MyOrder['order'], now = Date.now()): boolean {
  return !!order.returnWindow && windowOpen(order.returnWindow.exchangeUntil, now) && order.items.some((i) => i.returnableQty > 0);
}
