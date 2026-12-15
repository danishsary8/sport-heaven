import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type BodyOf } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { cartKey, type CartResponse } from './cartQuery';

export * from './cartQuery';
export type AddItemBody = BodyOf<'/v1/cart/items', 'post'>;

/** Every bag mutation returns the full bag: write it straight into the cache (other languages refetch). */
function useCartMutation<V>(send: (v: V) => Promise<CartResponse>) {
  const { lang } = useI18n();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: send,
    // One bag change at a time, so a slower answer can never overwrite a newer bag.
    scope: { id: 'cart' },
    onSuccess: async (data) => {
      await qc.cancelQueries({ queryKey: cartKey(lang) });
      qc.setQueryData(cartKey(lang), data);
      void qc.invalidateQueries({ queryKey: ['cart'], predicate: (q) => q.queryKey[1] !== lang });
      // Checkout totals and the bag's delivery estimate are quotes for this bag.
      void qc.invalidateQueries({ queryKey: ['checkout', 'quote'] });
    },
  });
}

export function useAddToCart() {
  return useCartMutation((body: AddItemBody) => apiFetch<CartResponse>('/v1/cart/items', { method: 'POST', body, withLang: true }));
}

export function useUpdateLine() {
  return useCartMutation(({ id, ...body }: { id: string; qty?: number; variantId?: string }) =>
    apiFetch<CartResponse>(`/v1/cart/items/${encodeURIComponent(id)}`, { method: 'PATCH', body, withLang: true }),
  );
}

export function useRemoveLine() {
  return useCartMutation((id: string) => apiFetch<CartResponse>(`/v1/cart/items/${encodeURIComponent(id)}`, { method: 'DELETE', withLang: true }));
}

export function useApplyPromo() {
  return useCartMutation((code: string) => apiFetch<CartResponse>('/v1/cart/promo', { method: 'PUT', body: { code }, withLang: true }));
}

export function useRemovePromo() {
  return useCartMutation(() => apiFetch<CartResponse>('/v1/cart/promo', { method: 'DELETE', withLang: true }));
}
