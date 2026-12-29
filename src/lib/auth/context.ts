import { createContext, useContext } from 'react';
import type { AuthAdapter, SessionResponse, SessionUser } from './types';

export type Status = 'loading' | 'guest' | 'member';
type CartMerged = NonNullable<SessionResponse['cartMerged']>;

export interface AuthValue {
  status: Status;
  sessionThrottled: boolean;
  user: SessionUser | null;
  cartMerged: CartMerged | null;
  adapter: AuthAdapter;
  /** Re-reads the session (e.g. after linking a phone or editing the profile). */
  refresh(): Promise<void>;
  signOut(): Promise<void>;
  clearCartMerged(): void;
}

export const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
