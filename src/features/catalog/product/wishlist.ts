import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isApiError, type ResponseOf } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { useI18n } from '../../../lib/i18n';
import { useToast } from '../../../ui';
import { readSaved, save, type SavedItem } from './savedItems';

import { wishlistKey } from './wishlistSync';
export { useSaved } from './wishlistSync';

export type Wishlist = ResponseOf<'/v1/me/wishlist', 'get'>;
const endpoint = (slug: string) => `/v1/me/wishlist/${encodeURIComponent(slug)}`;

export function useWishlist(enabled = true) {
  const { user, status } = useAuth();
  const { lang } = useI18n();
  return useQuery({
    queryKey: [...wishlistKey, user?.id, lang],
    queryFn: ({ signal }) => apiFetch<Wishlist>('/v1/me/wishlist', { withLang: true, signal }),
    enabled: enabled && status === 'member',
    staleTime: 30_000,
  });
}

export function useToggleWishlist() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const { t } = useI18n();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ slug, price, on }: SavedItem & { on: boolean }) => {
      if (!user) {
        if (on && readSaved('guest').length >= 200) throw new Error(t('wishlist.full'));
        try { save('guest', { slug, price }, on); }
        catch { throw new Error(t('wishlist.storage')); }
        return;
      }
      await apiFetch(endpoint(slug), { method: on ? 'PUT' : 'DELETE' });
      try { save(user.id, { slug, price }, on); } catch { /* Price history is optional for members. */ }
      await qc.invalidateQueries({ queryKey: [...wishlistKey, user.id] });
    },
    onError: (e) => toast.error(isApiError(e, 'wishlist_full') ? t('wishlist.full') : user ? t('common.error') : e.message),
  });
}
