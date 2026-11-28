/**
 * Meta (Facebook) Pixel, for measuring Facebook and Instagram ads. Off unless VITE_META_PIXEL_ID is set at build
 * time: then Meta's script loads after the page, and each page view is reported. Nothing else is sent.
 */
type Fbq = ((...args: unknown[]) => void) & { queue?: unknown[][]; loaded?: boolean; version?: string; push?: unknown };
declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

export const metaPixelId = (import.meta.env.VITE_META_PIXEL_ID as string | undefined)?.trim() || undefined;

let started = false;

/** Loads the pixel once (no-op without an ID). Returns whether it is on. */
export function startMetaPixel(id = metaPixelId, doc: Document = document): boolean {
  if (!id || !/^\d{5,20}$/.test(id)) return false;
  if (started) return true;
  started = true;
  const queue: unknown[][] = [];
  const fbq: Fbq = (...args: unknown[]) => void queue.push(args);
  Object.assign(fbq, { queue, loaded: true, version: '2.0', push: fbq });
  // Meta's script replaces the stub and replays the queue.
  window.fbq = window._fbq = fbq;
  const s = doc.createElement('script');
  s.async = true;
  s.src = 'https://connect.facebook.net/en_US/fbevents.js';
  doc.head.appendChild(s);
  window.fbq('init', id);
  return true;
}

/** Reports a page view (call on every route change). */
export function trackPageView(): void {
  window.fbq?.('track', 'PageView');
}
