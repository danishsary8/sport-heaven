/**
 * The one-time pass the API returns when the Turnstile check passes. The API creates a new account
 * only on a request that carries it, so it is sent with signed-in requests until it is replaced.
 */
let pass: string | null = null;

export const HUMAN_PASS_HEADER = 'x-human-pass';

export function humanPass(): string | null {
  return pass;
}

export function setHumanPass(next: string | null): void {
  pass = next;
}
