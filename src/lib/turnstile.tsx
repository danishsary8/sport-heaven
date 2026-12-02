import { useEffect, useRef } from 'react';
import { apiFetch } from './api';

/**
 * Cloudflare Turnstile: a free, privacy-friendly "are you human?" check.
 * On only when VITE_TURNSTILE_SITE_KEY is set; without it the forms work as before (local development).
 */
const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';
export const TURNSTILE_ON = SITE_KEY !== '';

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;
function loadScript(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile-unavailable')));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('turnstile-unavailable'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Renders the check and reports its token (null when it expires or fails).
 * Change `resetKey` to get a fresh token after each submit: a token can be used only once.
 */
export function Turnstile({ onToken, resetKey, lang = 'en' }: { onToken(token: string | null): void; resetKey: number; lang?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const report = useRef(onToken);
  useEffect(() => {
    report.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!TURNSTILE_ON) return;
    let cancelled = false;
    void loadScript()
      .then((api) => {
        if (cancelled || !box.current) return;
        widget.current = api.render(box.current, {
          sitekey: SITE_KEY,
          size: 'flexible',
          theme: 'light',
          language: lang === 'km' ? 'km' : 'en',
          callback: (token: string) => report.current(token),
          'expired-callback': () => report.current(null),
          'error-callback': () => report.current(null),
        });
      })
      .catch(() => report.current(null));
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [lang]);

  useEffect(() => {
    if (resetKey === 0 || !widget.current) return;
    report.current(null);
    window.turnstile?.reset(widget.current);
  }, [resetKey]);

  if (!TURNSTILE_ON) return null;
  return <div ref={box} className="min-h-[65px] w-full" />;
}

/** Asks the shop API to check the token with Cloudflare. Throws `human-check-failed` when it does not pass. */
export async function verifyHuman(token: string | null): Promise<void> {
  if (!TURNSTILE_ON) return;
  if (!token) throw new Error('human-check-missing');
  try {
    await apiFetch<{ ok: true }>('/v1/auth/human', { method: 'POST', body: { token } });
  } catch {
    throw new Error('human-check-failed');
  }
}
