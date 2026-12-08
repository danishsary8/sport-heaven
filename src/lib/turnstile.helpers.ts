import { apiFetch } from './api';

/**
 * Cloudflare Turnstile: a free, privacy-friendly "are you human?" check.
 * On only when VITE_TURNSTILE_SITE_KEY is set; without it the forms work as before (local development).
 */
export const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';

export const TURNSTILE_ON = SITE_KEY !== '';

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
