import { useSyncExternalStore } from 'react';

/**
 * Whether the shop runs as an app from the home screen (iPhone "Add to Home Screen", Android install).
 * There is no browser bar then, so the shop shows its own back button and a tab bar.
 */
const query = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(display-mode: standalone)') : null);

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return query()?.matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function subscribe(onChange: () => void) {
  const q = query();
  q?.addEventListener?.('change', onChange);
  return () => q?.removeEventListener?.('change', onChange);
}

export const useStandalone = () => useSyncExternalStore(subscribe, isStandalone, () => false);

/** Window events from the app tab bar to the header (which owns the menu and search panels). */
export const MENU_OPEN = 'sh:menu-open';
export const SEARCH_OPEN = 'sh:search-open';
