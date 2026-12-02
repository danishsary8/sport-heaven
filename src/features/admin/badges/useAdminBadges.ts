import { useEffect, useRef, useState } from 'react';
import { useAdminQuery } from '../api';

/** Counts shown on the admin menu, refreshed every minute. */
export interface AdminBadges {
  orders: number;
  returns: number;
  questions: number;
  reviews: number;
  latestOrderAt: string | null;
}

/** Which menu link each count belongs to. */
export const BADGE_FOR: Record<string, keyof Omit<AdminBadges, 'latestOrderAt'>> = {
  '/admin/orders': 'orders',
  '/admin/returns': 'returns',
  '/admin/questions': 'questions',
  '/admin/reviews': 'reviews',
};

const SOUND_KEY = 'sh.admin.sound';

function readSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** A short two-note chime made in the browser (no sound file to download). */
export function chime(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
    setTimeout(() => void ctx.close(), 1000);
  } catch {
    // Sound is a nicety; never break the page for it.
  }
}

/** True when the newest order is later than the one seen before (never on the first load). */
export function isNewOrder(previous: string | null | undefined, latest: string | null): boolean {
  if (previous === undefined || !latest) return false;
  return previous === null || Date.parse(latest) > Date.parse(previous);
}

export function useAdminBadges(onNewOrder: () => void) {
  const badges = useAdminQuery<AdminBadges>(['badges'], '/v1/admin/badges', undefined, { refetchInterval: 60_000 });
  const [sound, setSoundState] = useState(readSound);
  const seen = useRef<string | null | undefined>(undefined);
  const latest = badges.data?.latestOrderAt;

  useEffect(() => {
    if (latest === undefined) return;
    if (isNewOrder(seen.current, latest)) {
      if (sound) chime();
      onNewOrder();
    }
    seen.current = latest;
    // onNewOrder is a fresh function each render; only a new order should fire it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest]);

  const total = badges.data ? badges.data.orders + badges.data.returns + badges.data.questions + badges.data.reviews : 0;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, '');
    document.title = total > 0 ? `(${total}) ${base}` : base;
  });

  const setSound = (on: boolean) => {
    setSoundState(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    } catch {
      // Remembering the choice is optional.
    }
    if (on) chime();
  };

  return { badges: badges.data, sound, setSound };
}
