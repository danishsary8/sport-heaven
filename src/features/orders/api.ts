import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type BodyOf, type ResponseOf } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { readOrderAccess } from '../checkout/orderAccess';

export type OrderDetail = ResponseOf<'/v1/orders/{number}', 'get'>;
export type OrderView = OrderDetail['order'];
export type Payment = NonNullable<OrderDetail['payment']>;
export type PaymentStatus = ResponseOf<'/v1/orders/{number}/payment-status', 'get'>;
export type PayMethod = NonNullable<BodyOf<'/v1/orders/{number}/payments', 'post'>['method']>;
export type Tracked = ResponseOf<'/v1/orders/track', 'post'>;

export const orderKey = (number: string) => ['order', number] as const;

/** Every cached view of one order: the shop's, the member's, and the member's order list. */
export function invalidateOrder(qc: ReturnType<typeof useQueryClient>, number: string) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: orderKey(number) }),
    qc.invalidateQueries({ queryKey: ['me', 'order', number] }),
    qc.invalidateQueries({ queryKey: ['me', 'orders'] }),
  ]);
}

/** The token header for a guest's order (members are recognised by their sign-in). */
function accessHeaders(number: string): Record<string, string> {
  const access = readOrderAccess(number);
  return access?.token ? { 'x-order-token': access.token } : {};
}

export function useOrder(number: string) {
  const { lang } = useI18n();
  const { status } = useAuth();
  return useQuery({
    queryKey: [...orderKey(number), lang],
    queryFn: ({ signal }) => apiFetch<OrderDetail>(`/v1/orders/${encodeURIComponent(number)}`, { headers: accessHeaders(number), withLang: true, signal }),
    enabled: status !== 'loading',
  });
}

/** The shop bot's link for "Get updates on Telegram" (available: false when the shop has no bot). */
export function useTelegramLink(number: string) {
  return useQuery({
    queryKey: [...orderKey(number), 'telegram'],
    queryFn: ({ signal }) => apiFetch<{ available: boolean; url: string | null; linked: boolean }>(`/v1/orders/${encodeURIComponent(number)}/telegram`, { headers: accessHeaders(number), signal }),
    staleTime: 30_000,
    // After the customer taps the link, notice when they press Start in Telegram.
    refetchOnWindowFocus: true,
    retry: false,
  });
}

/** Poll visible checkout pages promptly, then back off during staff review or connection errors. */
export function usePaymentStatus(number: string, enabled: boolean) {
  return useQuery({
    queryKey: [...orderKey(number), 'payment-status'],
    queryFn: ({ signal }) => apiFetch<PaymentStatus>(`/v1/orders/${encodeURIComponent(number)}/payment-status`, { headers: accessHeaders(number), signal }),
    enabled,
    // Stop once the order is paid, expired or cancelled.
    refetchInterval: ({ state: { data, status } }) => {
      if (data && (data.status !== 'pending_payment' || data.paymentStatus !== 'unpaid')) return false;
      if (data?.paymentUnderReview) return 30_000;
      return status === 'error' ? 15_000 : 3000;
    },
    refetchIntervalInBackground: false,
    staleTime: 0,
  });
}

export function useSwitchPayment(number: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (method: PayMethod) => {
      const access = readOrderAccess(number);
      return apiFetch<ResponseOf<'/v1/orders/{number}/payments', 'post'>>(`/v1/orders/${encodeURIComponent(number)}/payments`, {
        method: 'POST',
        body: { method, ...(access ? { contactPhone: access.phone, orderAccessToken: access.token } : {}) },
      });
    },
    onSuccess: () => invalidateOrder(qc, number),
  });
}

export function useCancelOrder(number: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => {
      const access = readOrderAccess(number);
      return apiFetch(`/v1/orders/${encodeURIComponent(number)}/cancel`, { method: 'POST', body: access ? { contactPhone: access.phone, orderAccessToken: access.token } : {} });
    },
    onSuccess: () => invalidateOrder(qc, number),
  });
}

export function useTrackOrder() {
  return useMutation({
    mutationFn: (body: { orderNumber: string; phone: string }) => apiFetch<Tracked>('/v1/orders/track', { method: 'POST', body, withLang: true }),
  });
}
