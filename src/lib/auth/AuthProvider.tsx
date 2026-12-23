import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { apiFetch, configureApi, isApiError } from '../api';
import { AuthContext, type AuthValue, type Status } from './context';
import type { AuthAdapter, SessionResponse, SessionUser } from './types';

type CartMerged = NonNullable<SessionResponse['cartMerged']>;

/** Queries that are the same for everyone and survive sign-out. */
const PUBLIC_KEYS = new Set(['catalog', 'branches', 'geo', 'search']);

export function AuthProvider({ adapter, children }: { adapter: AuthAdapter; children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [cartMerged, setCartMerged] = useState<CartMerged | null>(null);
  const [sessionThrottled, setSessionThrottled] = useState(false);
  const syncing = useRef(0);
  const wasSignedIn = useRef(false);

  const dropPrivate = useCallback(() => {
    queryClient.removeQueries({ predicate: (q) => !PUBLIC_KEYS.has(String(q.queryKey[0])) });
  }, [queryClient]);

  const signOut = useCallback(async () => {
    syncing.current++;
    await adapter.signOut();
    setUser(null);
    setStatus('guest');
    dropPrivate();
  }, [adapter, dropPrivate]);

  const sync = useCallback(async () => {
    const id = ++syncing.current;
    setSessionThrottled(false);
    let retryAfter = 0;
    let throttled = false;
    // Never shorten a server cooldown or retry an authorization refusal.
    for (const wait of [0, 400, 1200]) {
      if (wait) await new Promise((r) => setTimeout(r, Math.max(wait, retryAfter)));
      if (id !== syncing.current) return;
      try {
        const session = await apiFetch<SessionResponse>('/v1/auth/session', { method: 'POST' });
        if (id !== syncing.current) return;
        setUser(session.user);
        setStatus('member');
        if (session.cartMerged && session.cartMerged.mergedLines > 0) setCartMerged(session.cartMerged);
        await queryClient.invalidateQueries({ queryKey: ['cart'] });
        return;
      } catch (e) {
        if (id !== syncing.current) return;
        throttled = isApiError(e) && e.status === 429;
        if (isApiError(e) && e.status > 0 && e.status < 500 && !throttled) break;
        retryAfter = isApiError(e) && throttled ? (e.retryAfterMs ?? 1000) : 0;
        if (retryAfter > 60_000) break;
      }
    }
    if (id !== syncing.current) return;
    setSessionThrottled(throttled);
    dropPrivate();
    // The API refused the account (or stayed down): browse as a guest rather than show a half signed-in shop.
    setUser(null);
    setStatus('guest');
  }, [queryClient, dropPrivate]);

  useEffect(() => {
    configureApi({ getToken: (force) => adapter.getToken(force), onUnauthorized: () => void signOut() });
  }, [adapter, signOut]);

  useEffect(
    () =>
      adapter.onChange((signedIn) => {
        if (signedIn) {
          wasSignedIn.current = true;
          void sync();
        } else {
          syncing.current++;
          setSessionThrottled(false);
          setUser(null);
          setStatus('guest');
          // Signed out elsewhere (another tab, expired session): nothing private stays in this tab's cache.
          if (wasSignedIn.current) dropPrivate();
          wasSignedIn.current = false;
        }
      }),
    [adapter, sync, dropPrivate],
  );

  useEffect(() => () => { syncing.current++; }, []);

  const value = useMemo<AuthValue>(
    () => ({ status, sessionThrottled, user, cartMerged, adapter, refresh: sync, signOut, clearCartMerged: () => setCartMerged(null) }),
    [status, sessionThrottled, user, cartMerged, adapter, sync, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
