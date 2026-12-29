import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { routes } from '../../app/routes';
import { renderRoutes } from '../../test/render';
import { accountEn } from './i18n';
import { accountKm } from './i18n.km';

vi.mock('../../lib/turnstile.helpers', () => ({
  REGISTRATION_BLOCKED: true,
  TURNSTILE_ON: false,
  SITE_KEY: '',
  verifyHuman: vi.fn(),
}));

it.each(['en', 'km'] as const)('blocks unconfigured registration before Firebase in %s', async (lang) => {
  const copy = lang === 'km' ? accountKm : accountEn;
  const { adapter } = renderRoutes(routes, '/sign-in?mode=register', { lang });
  const register = vi.spyOn(adapter, 'emailRegister');
  expect(await screen.findByText(copy['signIn.err.unavailable'])).toBeVisible();
  const submit = screen.getByRole('button', { name: copy['signIn.register'] });
  expect(submit).toBeDisabled();
  expect(screen.getByRole('button', { name: copy['signIn.google'] })).toBeDisabled();
  fireEvent.submit(submit.closest('form')!);
  expect(register).not.toHaveBeenCalled();
});
