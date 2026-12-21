import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../app/routes';
import { configureApi } from '../../lib/api';
import { API, server, setupMsw } from '../../test/msw';
import { renderRoutes } from '../../test/render';
import { MEMBER, sessionFor } from '../../test/fixtures';

setupMsw();

const MENU = {
  categories: [
    { slug: 'boots', name: 'Boots', productCount: 20 },
    { slug: 'jerseys', name: 'Jerseys', productCount: 30 },
  ],
  brands: [{ slug: 'nike', name: 'Nike', productCount: 12 }],
  collections: [],
};
const BRANCHES = {
  branches: [
    { id: 'sensok', name: 'Sport Heaven Sen Sok', shortName: 'Sen Sok', address: 'St 1986', district: 'Sen Sok', phone: '012 000 001', telegram: null, hours: '8:00–21:00', landmarks: null, lat: null, lng: null, pickupEnabled: true },
  ],
};
const cartWith = (qtys: number[]) => ({ cart: { lines: qtys.map((qty, i) => ({ id: String(i), qty })) } });

beforeEach(() => {
  configureApi({ baseUrl: API });
  server.use(
    http.get(`${API}/v1/catalog/menu`, () => HttpResponse.json(MENU)),
    http.get(`${API}/v1/branches`, () => HttpResponse.json(BRANCHES)),
    http.get(`${API}/v1/cart`, () => HttpResponse.json(cartWith([1, 2]))),
    http.get(`${API}/v1/catalog/home`, () => HttpResponse.json({ sections: [] })),
  );
});

describe('app shell', () => {
  it('keeps the footer below the first screen while a page loads, so it does not jump', async () => {
    renderRoutes(routes, '/');
    // jsdom has no layout: the guard is the full-viewport minimum on main (Lighthouse found a 0.24 shift without it).
    expect(await screen.findByRole('main')).toHaveClass('min-h-dvh');
  });

  it('shows the categories from the menu and the bag count', async () => {
    renderRoutes(routes, '/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(await within(nav).findByRole('link', { name: 'Boots' })).toHaveAttribute('href', '/c/boots');
    expect(await screen.findByRole('link', { name: 'Bag, 3 items' })).toBeTruthy();
    expect((await screen.findAllByText(/Sen Sok/)).length).toBeGreaterThan(0);
  });

  it('leaves GK & Essentials out of the top menu, keeping the API order', async () => {
    server.use(
      http.get(`${API}/v1/catalog/menu`, () =>
        HttpResponse.json({
          ...MENU,
          categories: ['boots', 'jerseys', 'balls', 'jackets', 'f1', 'essentials'].map((slug) => ({ slug, name: slug.toUpperCase(), productCount: 1 })),
        }),
      ),
    );
    renderRoutes(routes, '/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    await within(nav).findByRole('link', { name: 'JACKETS' });
    expect(within(nav).getAllByRole('link').map((l) => l.textContent).filter((x) => x === x?.toUpperCase() && x !== '')).toEqual(['BOOTS', 'JERSEYS', 'BALLS', 'JACKETS', 'F1']);
  });

  it('opens a category mega menu with sub-categories from the API, and closes it with Escape', async () => {
    server.use(
      http.get(`${API}/v1/catalog/filters`, () =>
        HttpResponse.json({
          total: 20,
          facets: [
            { key: 'surface', label: 'Surface', type: 'checkbox', options: [{ value: 'FG', label: 'FG', count: 8, selected: false }] },
            { key: 'brand', label: 'Brand', type: 'checkbox', options: [{ value: 'nike', label: 'Nike', count: 5, selected: false }] },
          ],
        }),
      ),
    );
    renderRoutes(routes, '/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    const toggle = await within(nav).findByRole('button', { name: 'Show Boots categories' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(await within(nav).findByRole('link', { name: /Firm ground \(FG\)/ })).toHaveAttribute('href', '/c/boots?surface=FG');
    expect(within(nav).getByRole('link', { name: /Nike/ })).toHaveAttribute('href', '/c/boots?brand=nike');
    expect(within(nav).getByRole('link', { name: 'Shop all Boots' })).toHaveAttribute('href', '/c/boots');
    fireEvent.keyDown(toggle, { key: 'Escape' });
    expect(within(nav).queryByRole('link', { name: 'Shop all Boots' })).toBeNull();
  });

  it('closes an open mega menu and the account menu when the page changes', async () => {
    const { router } = renderRoutes(routes, '/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    const toggle = await within(nav).findByRole('button', { name: 'Show Boots categories' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // The listing page loads lazily; until it is in, React keeps showing the page we came from.
    await act(() => router.navigate('/c/jerseys'));
    await waitFor(() => expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: 'Show Boots categories' })).toHaveAttribute('aria-expanded', 'false'));
    expect(within(screen.getByRole('navigation', { name: 'Main' })).queryByRole('link', { name: 'Shop all Boots' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Your account' }));
    expect(screen.getByRole('button', { name: 'Your account' })).toHaveAttribute('aria-expanded', 'true');
    await act(() => router.navigate('/help'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Your account' })).toHaveAttribute('aria-expanded', 'false'));
  });

  it('still renders the header when the bag cannot be loaded', async () => {
    server.use(http.get(`${API}/v1/cart`, () => HttpResponse.json({ error: { code: 'internal', message: 'x' } }, { status: 500 })));
    renderRoutes(routes, '/');
    expect(await screen.findByRole('link', { name: 'Bag' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sport Heaven home' })).toBeTruthy();
  });

  it('shows a 404 page with search for unknown links', async () => {
    renderRoutes(routes, '/nope/never');
    expect(await screen.findByRole('heading', { name: "This page doesn't exist" })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Search the shop' })).toHaveAttribute('href', '/search');
  });

  it('sends old hash links to the new product page', async () => {
    const { router } = renderRoutes(routes, '/#/products/abc-boot');
    await waitFor(() => expect(router.state.location.pathname).toBe('/p/abc-boot'));
  });

  it('opens the menu sheet with categories and the language switch', async () => {
    renderRoutes(routes, '/');
    (await screen.findByRole('button', { name: 'Menu' })).click();
    const dialog = await screen.findByRole('dialog', { name: 'Menu' });
    expect(await within(dialog).findByRole('link', { name: 'Jerseys' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'ខ្មែរ' })).toBeTruthy();
    // The name matches the visible label (WCAG 2.5.3, label in name).
    expect(within(dialog).getByRole('button', { name: 'EN' })).toBeTruthy();
  });
});

describe('account menu', () => {
  it('welcomes a guest and sends them to sign in or register', async () => {
    const { router } = renderRoutes(routes, '/shop');
    fireEvent.click(await screen.findByRole('button', { name: 'Your account' }));
    const panel = await screen.findByRole('region', { name: 'Sign in' });
    expect(within(panel).getByText('Welcome to Sport Heaven')).toBeTruthy();
    expect(within(panel).getByText('Order history')).toBeTruthy();
    expect(within(panel).getByRole('link', { name: 'Track an order' })).toHaveAttribute('href', '/track');
    expect(within(panel).queryByRole('button', { name: 'Sign out' })).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: 'Membership & benefits' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    expect(router.state.location.search).toBe('?mode=register');
  });

  it('closes on Escape and gives focus back to the icon', async () => {
    renderRoutes(routes, '/shop');
    const icon = await screen.findByRole('button', { name: 'Your account' });
    fireEvent.click(icon);
    expect(icon).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(icon).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(icon);
  });

  it('lets a member sign out from the menu', async () => {
    server.use(http.post(`${API}/v1/auth/session`, () => HttpResponse.json(sessionFor({ ...MEMBER, fullName: 'Sok Dara' }))));
    const { router } = renderRoutes(routes, '/help', { signedIn: true });
    const icon = await screen.findByRole('button', { name: 'Your account' });
    // The green dot shows once the session is ready.
    await waitFor(() => expect(icon.querySelector('.bg-success')).not.toBeNull());
    fireEvent.click(icon);
    const panel = await screen.findByRole('region', { name: 'Account' });
    expect(within(panel).getByText('Hi, Sok')).toBeTruthy();
    expect(within(panel).getByRole('link', { name: 'Order history' })).toHaveAttribute('href', '/account/orders');
    fireEvent.click(within(panel).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    // The router publishes its location before React commits the page.
    // Opening the menu on the departing page races its close-on-navigation handler.
    await screen.findByRole('region', { name: 'Featured' });
    // Signed out: the same icon now opens the guest welcome.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Your account' }).querySelector('.bg-success')).toBeNull());
    const again = screen.getByRole('button', { name: 'Your account' });
    if (again.getAttribute('aria-expanded') !== 'true') fireEvent.click(again);
    expect(await screen.findByText('Welcome to Sport Heaven', {}, { timeout: 3000 })).toBeTruthy();
  });
});
