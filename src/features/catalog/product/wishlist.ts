import { transfer } from './wishlistTransfer';
import { createContext, useContext, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isApiError, type ResponseOf } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { useI18n } from '../../../lib/i18n';
import { useToast } from '../../../ui';
import { claimGuest, readSaved, save, useSavedItems, type SavedItem } from './savedItems';

export type Wishlist = ResponseOf<'/v1/me/wishlist', 'get'>;
const wishlistKey = ['me', 'wishlist'] as const;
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

export const SavedContext = createContext<{ saved: SavedItem[]; failed: boolean }>({ saved: [], failed: false });
export const useSaved = () => useContext(SavedContext);

// Mounted once under auth. PUT is idempotent, and serial writes avoid a burst on login.
export function useWishlistSync() {
  const { user, status } = useAuth();
  const owner = status === 'member' ? user?.id : undefined;
  const saved = useSavedItems(owner ?? 'guest');
  const [failedOwner, setFailedOwner] = useState<string>();
  const qc = useQueryClient();
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    const { signal } = controller;
    let running = false;
    async function sync(id: string) {
      if (running) return;
      running = true;
      let transferring = false;
      let failed = false;
      try {
        claimGuest(id);
        if (readSaved(id).some((item) => item.pending)) {
          transferring = true;
          await transfer(id, signal);
        }
      } catch {
        failed = true;
        // Keep unsent items in this account's queue for the next connection or retry.
      } finally {
        running = false;
        if (!signal.aborted) setFailedOwner(failed ? id : undefined);
        if (transferring && !signal.aborted) void qc.invalidateQueries({ queryKey: [...wishlistKey, id] });
      }
    }
    const retry = () => void sync(owner);
    retry();
    window.addEventListener('online', retry);
    window.addEventListener('wishlist:retry', retry);
    return () => {
      controller.abort();
      window.removeEventListener('online', retry);
      window.removeEventListener('wishlist:retry', retry);
    };
  }, [owner, qc]);
  return { saved, failed: !!owner && owner === failedOwner };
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
