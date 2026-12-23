import type { AuthAdapter, PhoneConfirmation } from './types';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
}

/** Firebase phone (SMS), email/password, Google and (optionally) Facebook sign-in. Firebase is loaded on first use, keeping it out of the first page load. */
export function createFirebaseAdapter(config: FirebaseWebConfig, opts: { facebook?: boolean } = {}): AuthAdapter {
  const load = async () => {
    const [{ getApp, getApps, initializeApp }, authMod] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
    const app = getApps().length ? getApp() : initializeApp(config);
    return { auth: authMod.getAuth(app), authMod };
  };
  let loaded: ReturnType<typeof load> | null = null;
  const firebase = () => (loaded ??= load());

  // One invisible reCAPTCHA at a time: making a second one in the same box (e.g. "Resend code") throws.
  let current: { clear(): void } | null = null;
  const verifier = async (containerId: string) => {
    const { auth, authMod } = await firebase();
    try {
      current?.clear();
    } catch {
      /* already gone */
    }
    const next = new authMod.RecaptchaVerifier(auth, containerId, { size: 'invisible' });
    current = next;
    return next;
  };

  return {
    onChange(cb) {
      let unsubscribe: (() => void) | null = null;
      let cancelled = false;
      void firebase().then(({ auth, authMod }) => {
        if (!cancelled) unsubscribe = authMod.onIdTokenChanged(auth, (u) => cb(u !== null));
      });
      return () => {
        cancelled = true;
        unsubscribe?.();
      };
    },
    async getToken(forceRefresh) {
      const { auth } = await firebase();
      return auth.currentUser ? auth.currentUser.getIdToken(forceRefresh) : null;
    },
    async signOut() {
      const { auth, authMod } = await firebase();
      await authMod.signOut(auth);
    },
    async startPhone(e164, containerId): Promise<PhoneConfirmation> {
      const { auth, authMod } = await firebase();
      const result = await authMod.signInWithPhoneNumber(auth, e164, await verifier(containerId));
      return { confirm: async (code) => void (await result.confirm(code)) };
    },
    async linkPhone(e164, containerId): Promise<PhoneConfirmation> {
      const { auth, authMod } = await firebase();
      if (!auth.currentUser) throw new Error('Sign in first');
      const result = await authMod.linkWithPhoneNumber(auth.currentUser, e164, await verifier(containerId));
      return { confirm: async (code) => void (await result.confirm(code)) };
    },
    async google() {
      const { auth, authMod } = await firebase();
      const provider = new authMod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await authMod.signInWithPopup(auth, provider);
    },
    async emailSignIn(email, password) {
      const { auth, authMod } = await firebase();
      await authMod.signInWithEmailAndPassword(auth, email, password);
    },
    async emailRegister(name, email, password) {
      const { auth, authMod } = await firebase();
      const { user } = await authMod.createUserWithEmailAndPassword(auth, email, password);
      if (name) await authMod.updateProfile(user, { displayName: name });
      // The shop saves the email once it is verified; the account works straight away either way.
      const verificationSent = await authMod.sendEmailVerification(user).then(() => true, () => false);
      await user.getIdToken(true);
      return { verificationSent };
    },
    async sendPasswordReset(email) {
      const { auth, authMod } = await firebase();
      await authMod.sendPasswordResetEmail(auth, email);
    },
    async resendVerification() {
      const { auth, authMod } = await firebase();
      if (!auth.currentUser) throw new Error('auth/no-current-user');
      await authMod.sendEmailVerification(auth.currentUser);
    },
    async emailVerified() {
      const { auth } = await firebase();
      const user = auth.currentUser;
      if (!user) return false;
      await user.reload().catch(() => undefined);
      return user.emailVerified || !user.email;
    },
    ...(opts.facebook
      ? {
          async facebook() {
            const { auth, authMod } = await firebase();
            await authMod.signInWithPopup(auth, new authMod.FacebookAuthProvider());
          },
        }
      : {}),
  };
}
