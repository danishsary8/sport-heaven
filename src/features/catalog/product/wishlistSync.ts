import { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../lib/auth';
import { claimGuest, readSaved, useSavedItems, type SavedItem } from './savedItems';
import { transfer } from './wishlistTransfer';

export const wishlistKey = ['me', 'wishlist'] as const;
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
