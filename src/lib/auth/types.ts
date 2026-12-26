import type { ResponseOf } from '../api';

export type SessionResponse = ResponseOf<'/v1/auth/session', 'post'>;
export type SessionUser = SessionResponse['user'];

export interface PhoneConfirmation {
  confirm(code: string): Promise<void>;
}

/** The sign-in provider behind the shop (Firebase in production, an in-memory stand-in for end-to-end tests). */
export interface AuthAdapter {
  onChange(cb: (signedIn: boolean) => void): () => void;
  getToken(forceRefresh?: boolean): Promise<string | null>;
  signOut(): Promise<void>;
  startPhone(e164: string, recaptchaContainerId: string): Promise<PhoneConfirmation>;
  google(): Promise<void>;
  /** Email and password (free on Firebase, unlike SMS). */
  emailSignIn(email: string, password: string): Promise<void>;
  /** Creates the account, sets the name and sends a verification email. */
  emailRegister(name: string, email: string, password: string): Promise<{ verificationSent: boolean }>;
  sendPasswordReset(email: string): Promise<void>;
  /** Sends the signed-in person's email verification link again. */
  resendVerification(): Promise<void>;
  /** True when the signed-in person's email is confirmed (or they signed in without an email). */
  emailVerified(): Promise<boolean>;
  /** Present only when Facebook sign-in is set up (VITE_AUTH_FACEBOOK=true). */
  facebook?(): Promise<void>;
  linkPhone?(e164: string, recaptchaContainerId: string): Promise<PhoneConfirmation>;
  /** End-to-end tests only; present only when VITE_AUTH_TEST_MODE=true at build time. */
  testSignIn?(token: string): Promise<void>;
}
