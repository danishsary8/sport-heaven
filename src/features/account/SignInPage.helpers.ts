import type { useI18n } from '../../lib/i18n';

export type Flow = 'email' | 'phone' | 'google';

/** Turns a Firebase or security-check error into plain words. `flow` keeps an email problem from showing the SMS message. */
export function friendly(e: unknown, t: ReturnType<typeof useI18n>['t'], flow: Flow = 'email'): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/human-check-unavailable/.test(msg)) return t('signIn.err.unavailable');
  if (/human-check-missing/.test(msg)) return t('signIn.err.human');
  if (/human-check-failed/.test(msg)) return t('signIn.err.humanFailed');
  if (/invalid-verification-code|code-expired/.test(msg)) return t('signIn.err.code');
  if (/too-many-requests|quota/.test(msg)) return t('signIn.err.tooMany');
  if (/invalid-phone-number/.test(msg)) return t('signIn.err.phone');
  if (/popup-closed|cancelled-popup|popup-blocked/.test(msg)) return t('signIn.err.popup');
  if (/user-disabled/.test(msg)) return t('signIn.err.disabled');
  if (/billing-not-enabled|captcha-check-failed/.test(msg)) return t('signIn.err.phoneOff');
  if (/operation-not-allowed|admin-restricted/.test(msg)) return t(flow === 'phone' ? 'signIn.err.phoneOff' : flow === 'email' ? 'signIn.err.emailOff' : 'signIn.err.notSetUp');
  if (/missing-password/.test(msg)) return t('signIn.err.missingPassword');
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(msg)) return t('signIn.err.wrong');
  if (/email-already-in-use/.test(msg)) return t('signIn.err.emailUsed');
  if (/weak-password/.test(msg)) return t('signIn.err.weak');
  if (/invalid-email|missing-email/.test(msg)) return t('signIn.err.email');
  if (/account-exists-with-different-credential/.test(msg)) return t('signIn.err.otherMethod');
  if (/not set up/.test(msg)) return t('signIn.err.notSetUp');
  if (/network/.test(msg)) return t('signIn.err.network');
  return msg && !msg.startsWith('auth/') ? msg : t('common.error');
}
