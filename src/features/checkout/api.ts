import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { ApiError, NETWORK_MESSAGE, apiFetch, type BodyOf, type ResponseOf } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export type QuoteBody = BodyOf<'/v1/checkout/quote', 'post'>;
export type Quote = ResponseOf<'/v1/checkout/quote', 'post'>;
export type OrderBody = BodyOf<'/v1/orders', 'post'>;
export type OrderResponse = ResponseOf<'/v1/orders', 'post'>;
export type Order = OrderResponse['order'];

/** A quote for the current bag; the key includes everything the price depends on. */
export function useQuote(body: QuoteBody | null) {
  const { lang } = useI18n();
  return useQuery({
    queryKey: ['checkout', 'quote', lang, body],
    queryFn: async ({ signal }) => {
      const quote = await apiFetch<Quote>('/v1/checkout/quote', { method: 'POST', body: { ...body, lang }, signal });
      if (!/^[a-f0-9]{64}$/.test(quote.quoteVersion) || !(quote.khrRate > 0)) {
        throw new ApiError('incomplete_quote', 0, NETWORK_MESSAGE);
      }
      return quote;
    },
    enabled: !!body,
    staleTime: 0,
    placeholderData: (prev) => prev,
  });
}

export function usePlaceOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, key }: { body: OrderBody; key: string }) => {
      const result = await apiFetch<OrderResponse>('/v1/orders', {
        method: 'POST',
        body,
        headers: { 'idempotency-key': key },
      });
      // A proxy can return an empty or incomplete 2xx after the server committed the order.
      const order = result?.order;
      if (!order?.number || !order.paymentMethod || !order.paymentStatus) {
        throw new ApiError('network', 0, NETWORK_MESSAGE);
      }
      return result;
    },
    // Spending store credit changes the balance shown elsewhere.
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['me', 'credit'] }),
  });
}
