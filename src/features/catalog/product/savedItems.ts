import { useMemo, useSyncExternalStore } from 'react';

export type SavedItem = { slug: string; price: number; pending?: boolean };
const prefix = 'sc.saved.v1.';
const changed = 'sc:saved';

function snapshot(owner: string) {
  try {
    return localStorage.getItem(prefix + owner);
  } catch {
    return null;
  }
}

function decode(raw: string | null): SavedItem[] {
  try {
    const entries: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(entries)) return [];
    const seen = new Set<string>();
    return entries.filter((v): v is SavedItem => {
      if (!v || typeof v.slug !== 'string' || !/^[a-z0-9-]+$/.test(v.slug) ||
          !Number.isSafeInteger(v.price) || v.price < 0 || seen.has(v.slug)) return false;
      seen.add(v.slug);
      return true;
    });
  } catch {
    return [];
  }
}

function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh);
  window.addEventListener(changed, refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener(changed, refresh);
  };
}

export function useSavedItems(owner: string) {
  const raw = useSyncExternalStore(subscribe, () => snapshot(owner));
  return useMemo(() => decode(raw), [raw]);
}

export const readSaved = (owner: string) => decode(snapshot(owner));

function write(owner: string, items: SavedItem[]) {
  if (items.length) localStorage.setItem(prefix + owner, JSON.stringify(items));
  else localStorage.removeItem(prefix + owner);
  window.dispatchEvent(new Event(changed));
}

export function save(owner: string, item: SavedItem, on: boolean) {
  const rest = readSaved(owner).filter((p) => p.slug !== item.slug);
  write(owner, on ? [item, ...rest] : rest);
}

// Bind retries to the account that signed in, even if a different account uses this device later.
export function claimGuest(owner: string) {
  const guest = readSaved('guest');
  if (!guest.length) return;
  const existing = readSaved(owner);
  const incoming = new Set(guest.map((p) => p.slug));
  write(owner, [...guest.map((p) => ({ ...p, pending: true })), ...existing.filter((p) => !incoming.has(p.slug))]);
  write('guest', []);
}
