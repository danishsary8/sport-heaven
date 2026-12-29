import { expect, it, vi } from 'vitest';
import { createFirebaseAdapter } from './firebase';

vi.mock('firebase/app', () => ({ getApp: () => ({}), getApps: () => [], initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  createUserWithEmailAndPassword: async () => ({ user: { getIdToken: async () => 'token' } }),
  updateProfile: async () => {},
  sendEmailVerification: async () => { throw new Error('offline'); },
}));

it('distinguishes verification delivery failure from account creation failure', async () => {
  const adapter = createFirebaseAdapter({ apiKey: 'fake' });
  await expect(adapter.emailRegister('Dara', 'dara@example.com', 'password1')).resolves.toEqual({ verificationSent: false });
});
