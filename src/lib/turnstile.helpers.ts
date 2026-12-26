import { apiFetch, isApiError } from './api';
import { setHumanPass } from './humanPass';

/**
 * Cloudflare Turnstile: a free, privacy-friendly "are you human?" check.
 * On only when VITE_TURNSTILE_SITE_KEY is set; without it the forms work as before (local development).
 */
export const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';

const production = import.meta.env.PROD && !(import.meta.env.MODE === 'e2e' && import.meta.env.VITE_AUTH_TEST_MODE === 'true');
// Cloudflare's dummy keys are for automated testing only.
export const REGISTRATION_BLOCKED = production && (!SITE_KEY || /^[123]x0+(AA|AB|BB|FF)$/.test(SITE_KEY));
export const TURNSTILE_ON = !!SITE_KEY && !REGISTRATION_BLOCKED;

/**
 * Asks the shop API to check the token with Cloudflare and keeps the one-time pass it returns (the API
 * needs it to create a new account). Throws `human-check-failed` when the check does not pass.
 */
export async function verifyHuman(token: string | null): Promise<void> {
  if (REGISTRATION_BLOCKED) {
    setHumanPass(null);
    throw new Error('human-check-unavailable');
  }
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
  // A skipped check or a legacy response cannot authorize production registration.
  if (production && (answer?.ok !== true || typeof answer.pass !== 'string' || !answer.pass.trim())) {
    setHumanPass(null);
    throw new Error('human-check-unavailable');
  }
  if (answer.pass) setHumanPass(answer.pass);
}
