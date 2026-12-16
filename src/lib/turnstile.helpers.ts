import { apiFetch, isApiError } from './api';
import { setHumanPass } from './humanPass';

/**
 * Cloudflare Turnstile: a free, privacy-friendly "are you human?" check.
 * On only when VITE_TURNSTILE_SITE_KEY is set; without it the forms work as before (local development).
 */
export const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';

export const TURNSTILE_ON = SITE_KEY !== '';

/**
 * Asks the shop API to check the token with Cloudflare and keeps the one-time pass it returns (the API
 * needs it to create a new account). Throws `human-check-failed` when the check does not pass.
 */
export async function verifyHuman(token: string | null): Promise<void> {
  if (!TURNSTILE_ON) return;
  if (!token) throw new Error('human-check-missing');
  let answer: { ok: true; pass?: string };
  try {
    answer = await apiFetch<{ ok: true; pass?: string }>('/v1/auth/human', { method: 'POST', body: { token } });
  } catch (err) {
    if (isApiError(err, 'human_check_unavailable') && err.status === 503) {
      setHumanPass(null);
      throw new Error('human-check-unavailable', { cause: err });
    }
    throw new Error('human-check-failed', { cause: err });
  }
  // An older API answers without a pass; keep any earlier one rather than drop it.
  if (answer.pass) setHumanPass(answer.pass);
}
