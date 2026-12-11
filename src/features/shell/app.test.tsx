import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app/routes';
import { configureApi } from '../../lib/api';
import { API, server, setupMsw } from '../../test/msw';
import { renderRoutes } from '../../test/render';
import { parentOf } from './BackButton.helpers';

setupMsw();

const MENU = { categories: [{ slug: 'boots', name: 'Boots', productCount: 20 }], brands: [], collections: [] };

/** Pretends the shop was opened from the home screen (display-mode: standalone). */
function asHomeScreenApp(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: on && q.includes('standalone'),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
}

beforeEach(() => {
  configureApi({ baseUrl: API });
  try {
    localStorage.clear();
  } catch {
    /* ignore */
  }
  server.use(
    http.get(`${API}/v1/catalog/menu`, () => HttpResponse.json(MENU)),
    http.get(`${API}/v1/branches`, () => HttpResponse.json({ branches: [] })),
    http.get(`${API}/v1/cart`, () => HttpResponse.json({ cart: { lines: [{ id: '1', qty: 2 }] } })),
    http.get(`${API}/v1/catalog/home`, () => HttpResponse.json({ sections: [] })),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('home-screen app', () => {
  it('knows where back goes when the app was opened on a page', () => {
    expect(parentOf('/p/f50-elite')).toBe('/shop');
    expect(parentOf('/c/boots')).toBe('/shop');
    expect(parentOf('/order/SC-2611-ABCDE')).toBe('/account/orders');
    expect(parentOf('/help/delivery')).toBe('/help');
    expect(parentOf('/account/orders/SC-2611-ABCDE')).toBe('/account/orders');
    expect(parentOf('/stores')).toBe('/');
  });

  it('shows a back button and the bottom tabs, each a real page', async () => {
    asHomeScreenApp(true);
    const { router } = renderRoutes(routes, '/help');
    const back = await screen.findByRole('button', { name: 'Back' });
    const tabs = await screen.findByRole('navigation', { name: 'App tabs' });
    expect(within(tabs).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(within(tabs).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
    expect(await within(tabs).findByRole('link', { name: 'Bag, 2 items' })).toHaveAttribute('href', '/bag');
    expect(within(tabs).getByRole('link', { name: 'Shop' })).toHaveAttribute('href', '/shop');
    expect(within(tabs).getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/search');
    // The header leaves search, account and bag to the tabs.
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Your account' }).closest('div.ml-auto')).toHaveClass('max-lg:hidden');
    // Opened straight on this page: back goes to the page above it.
    fireEvent.click(back);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('keeps the website as it was in a normal browser', async () => {
    asHomeScreenApp(false);
    renderRoutes(routes, '/help');
    expect(await screen.findByRole('button', { name: 'Menu' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'App tabs' })).toBeNull();
  });
});

describe('sign-in reminder', () => {
  it('invites guests on the home page, and "Not now" hides it', async () => {
    renderRoutes(routes, '/');
    const nudge = await screen.findByRole('region', { name: 'Join Sport Heaven: it is free' });
    expect(within(nudge).getByRole('link', { name: 'Sign in or create account' })).toHaveAttribute('href', '/sign-in');
    fireEvent.click(within(nudge).getAllByRole('button', { name: 'Not now' })[1]!);
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Join Sport Heaven: it is free' })).toBeNull());
  });

  it('is not shown to members', async () => {
    renderRoutes(routes, '/', { signedIn: true });
    expect(await screen.findByRole('main')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByRole('region', { name: 'Join Sport Heaven: it is free' })).toBeNull();
  });
});
