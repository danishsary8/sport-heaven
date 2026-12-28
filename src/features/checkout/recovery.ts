import { apiFetch, type ResponseOf } from '../../lib/api';

export function newKey(): string {
  if (typeof globalThis.crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64;
  bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

const pending = 'sc.pendingCheckout';
export function pendingKey(): string | null {
  try {
    return sessionStorage.getItem(pending);
  } catch {
    return null;
  }
}

const pendingOwner = 'sc.pendingCheckoutOwner';

export function pendingMember(): string | null {
  try {
    return sessionStorage.getItem(pendingOwner);
  } catch {
    return null;
  }
}

export function rememberAttempt(key: string | null, memberId?: string): void {
  try {
    sessionStorage.removeItem(pendingOwner);
    if (key) {
      sessionStorage.setItem(pending, key);
      if (memberId) sessionStorage.setItem(pendingOwner, memberId);
    } else sessionStorage.removeItem(pending);
  } catch {
    // In-memory retries still work when browser storage is unavailable.
  }
}

export function recoverOrder(key: string, signal?: AbortSignal) {
  return apiFetch<ResponseOf<'/v1/checkout/recover', 'post'>>('/v1/checkout/recover', {
    method: 'POST', headers: { 'idempotency-key': key }, signal,
  });
}
