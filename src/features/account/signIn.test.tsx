import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app/routes';
import { configureApi } from '../../lib/api';
import { BRANCHES, MENU, MEMBER, cart, sessionFor } from '../../test/fixtures';
import { API, server, setupMsw } from '../../test/msw';
import { renderRoutes } from '../../test/render';
import { friendly } from './SignInPage.helpers';
import { accountEn } from './i18n';

setupMsw();

let auths: (string | null)[] = [];
let merged: { mergedLines: number; cappedLines: number } | null = null;

beforeEach(() => {
  auths = [];
  merged = null;
  configureApi({ baseUrl: API });
  server.use(
    http.get(`${API}/v1/catalog/menu`, () => HttpResponse.json(MENU)),
    http.get(`${API}/v1/branches`, () => HttpResponse.json(BRANCHES)),
    http.get(`${API}/v1/cart`, () => HttpResponse.json(cart([]))),
    http.get(`${API}/v1/catalog/home`, () => HttpResponse.json({ sections: [] })),
    http.get(`${API}/v1/me`, () => HttpResponse.json({ user: MEMBER })),
    http.get(`${API}/v1/me/orders`, () => HttpResponse.json({ orders: [], nextCursor: null })),
    http.get(`${API}/v1/me/loyalty`, () => HttpResponse.json({ tier: 'bronze', points: 0, lifetimeSpendCents: 0, nextTier: null, history: [] })),
    http.post(`${API}/v1/auth/session`, ({ request }) => {
      auths.push(request.headers.get('authorization'));
      return HttpResponse.json({ ...sessionFor({ ...MEMBER, phone: '+85512345678' }), cartMerged: merged });
    }),
  );
});

async function signInWithPhone(code = '123456') {
  fireEvent.click(await screen.findByRole('tab', { name: 'Phone' }));
  fireEvent.change(await screen.findByLabelText('Phone number'), { target: { value: '012 345 678' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
  fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('sign in', () => {
  it('signs in with email and password from the Email tab', async () => {
    const { router } = renderRoutes(routes, '/sign-in', { state: { from: '/checkout' } });
    expect(await screen.findByRole('tab', { name: 'Email' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toHaveTextContent('Continue with Google');
    expect(screen.queryByRole('button', { name: /Facebook/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'nope' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter an email like name@example.com.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'dara@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));
    expect(auths[0]).toBe('Bearer test:email-daraexamplecom:-:dara@example.com');
  });

  it('says when the password is wrong, and offers reset and register', async () => {
    renderRoutes(routes, '/sign-in');
    fireEvent.click(await screen.findByRole('tab', { name: 'Email' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'dara@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/don't match/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Forgot your password?' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Check dara@example.com for a link to reset your password.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }));

    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Dara' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Use a password with at least 8 characters.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'longenough' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'longenougX' } });
    expect(screen.getByLabelText('Confirm password')).toHaveAttribute('aria-invalid', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("The passwords don't match.");
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'longenough' } });
    expect(screen.getByText('Passwords match.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(auths).toHaveLength(1));
  });

  it('signs in with a phone code and returns to where the shopper came from', async () => {
    const { router } = renderRoutes(routes, '/sign-in', { state: { from: '/checkout' } });
    await signInWithPhone();
    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));
    expect(auths[0]).toBe('Bearer test:phone-85512345678:+85512345678:-');
  });

  it('says when the code is wrong', async () => {
    renderRoutes(routes, '/sign-in');
    await signInWithPhone('000000');
    expect(await screen.findByText("That code isn't right. Check the SMS and try again.")).toBeTruthy();
    expect(auths).toEqual([]);
  });

  it('offers to continue as a guest when coming from checkout', async () => {
    renderRoutes(routes, '/sign-in', { state: { from: '/checkout' } });
    expect(await screen.findByRole('link', { name: 'Continue as a guest' })).toHaveAttribute('href', '/checkout');
  });

  it('tells the member their earlier bag was added', async () => {
    merged = { mergedLines: 2, cappedLines: 0 };
    renderRoutes(routes, '/sign-in');
    await signInWithPhone();
    expect(await screen.findByText('We added 2 items from your earlier bag.')).toBeTruthy();
  });

  it('sends a signed-in member straight to their account', async () => {
    const { router } = renderRoutes(routes, '/sign-in', { signedIn: true });
    await waitFor(() => expect(router.state.location.pathname).toBe('/account'));
  });
});

describe('create account', () => {
  it('opens straight on the register form from ?mode=register', async () => {
    renderRoutes(routes, '/sign-in?mode=register');
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeTruthy();
    expect(screen.getByLabelText('Confirm password')).toBeTruthy();
  });

  it('asks the new member to check their email, offers a resend, then continues', async () => {
    const { router } = renderRoutes(routes, '/sign-in?mode=register', { state: { from: '/checkout' } });
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Dara' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'dara@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'longenough' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'longenough' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeTruthy();
    expect(screen.getByText(/We sent a link to dara@example.com/)).toBeTruthy();
    // Just sent, so resending waits a minute.
    expect(screen.getByRole('button', { name: /Resend in \d+s/ })).toBeDisabled();
    expect(router.state.location.pathname).toBe('/sign-in');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));
  });
});

describe('reset and resend', () => {
  it('waits before a reset link can be sent again', async () => {
    renderRoutes(routes, '/sign-in?mode=reset');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Email' }), { target: { value: 'dara@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Check dara@example.com for a link to reset your password.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Resend in \d+s/ })).toBeDisabled();
  });

  it('offers to resend the SMS code after a wait', async () => {
    renderRoutes(routes, '/sign-in');
    fireEvent.click(await screen.findByRole('tab', { name: 'Phone' }));
    fireEvent.change(await screen.findByLabelText('Phone number'), { target: { value: '012 345 678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByLabelText('6-digit code');
    expect(screen.getByRole('button', { name: /Resend in \d+s/ })).toBeDisabled();
  });

  it('asks for the password instead of saying it is wrong when it is empty', async () => {
    renderRoutes(routes, '/sign-in');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Email' }), { target: { value: 'dara@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your password.');
  });
});

describe('error messages', () => {
  const t = (k: string) => (accountEn as Record<string, string>)[k] ?? k;
  it('never shows the SMS message for an email problem', () => {
    const off = new Error('Firebase: Error (auth/operation-not-allowed).');
    expect(friendly(off, t as never, 'email')).toBe(accountEn['signIn.err.emailOff']);
    expect(friendly(off, t as never, 'phone')).toBe(accountEn['signIn.err.phoneOff']);
    expect(friendly(new Error('auth/admin-restricted-operation'), t as never, 'email')).toBe(accountEn['signIn.err.emailOff']);
  });

  it('explains a turned-off account and a failed security check', () => {
    expect(friendly(new Error('auth/user-disabled'), t as never)).toBe(accountEn['signIn.err.disabled']);
    expect(friendly(new Error('human-check-failed'), t as never)).toBe(accountEn['signIn.err.humanFailed']);
  });
});

it('offers immediate resend after failed delivery without registering twice', async () => {
  const { adapter } = renderRoutes(routes, '/sign-in?mode=register');
  const register = vi.spyOn(adapter, 'emailRegister').mockResolvedValue({ verificationSent: false });
  const resend = vi.spyOn(adapter, 'resendVerification').mockResolvedValue();
  fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Dara' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'dara@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } });
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'password1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t send/);
  expect(screen.queryByText(/We sent a link/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Resend email' }));
  expect(await screen.findByText(/Sent again/)).toBeTruthy();
  expect(resend).toHaveBeenCalledOnce();
  expect(register).toHaveBeenCalledOnce();
});
