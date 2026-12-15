import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { routes } from '../../app/routes';
import { configureApi } from '../../lib/api';
import { BRANCHES, MENU, cart, product, sessionFor } from '../../test/fixtures';
import { API, server, setupMsw } from '../../test/msw';
import { renderRoutes } from '../../test/render';
import { readSaved, save, claimGuest } from '../catalog/product/savedItems';
import { WishlistButton } from '../catalog/product/WishlistButton';

setupMsw();
beforeEach(() => {
  configureApi({ baseUrl: API });
  server.use(
    http.get(`${API}/v1/catalog/menu`, () => HttpResponse.json(MENU)),
    http.get(`${API}/v1/branches`, () => HttpResponse.json(BRANCHES)),
    http.get(`${API}/v1/cart`, () => HttpResponse.json(cart([]))),
    http.post(`${API}/v1/auth/session`, () => HttpResponse.json(sessionFor())),
    http.get(`${API}/v1/catalog/products/product-1`, () => HttpResponse.json({ product: product(1, { priceCents: 8000 }) })),
    http.get(`${API}/v1/catalog/products/product-2`, () => HttpResponse.json({ product: product(2, { availability: 'out' }) })),
  );
});
afterEach(() => localStorage.clear());

it('saves without login, compares current price and removes with a single heart', async () => {
  const page = renderRoutes([{ path: '/', element: <WishlistButton slug="product-1" price={9000} /> }]);
  const heart = screen.getByRole('button', { name: 'Save to wishlist' });
  await waitFor(() => expect(heart).toBeEnabled());
  fireEvent.click(heart);
  await waitFor(() => expect(heart).toHaveAttribute('aria-pressed', 'true'));
  page.unmount();
  renderRoutes(routes, '/wishlist');
  expect(await screen.findByText(/Price down \$10/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Quick add Product 1' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Remove Product 1 from your wishlist' }));
  expect(await screen.findByText('Your wishlist is empty')).toBeVisible();
  expect(readSaved('guest')).toEqual([]);
});

it('shows the Khmer guest wishlist without a quick-add action for sold-out stock', async () => {
  save('guest', { slug: 'product-2', price: 9000 }, true);
  renderRoutes(routes, '/wishlist', { lang: 'km' });
  expect(await screen.findByText('Product 2')).toBeVisible();
  expect(screen.getByText('ចូលគណនីដើម្បីរក្សាទុកទំនិញទាំងនេះ')).toBeVisible();
  expect(document.querySelector('article button[aria-haspopup="dialog"]')).toBeNull();
});

it('keeps a failed transfer scoped to the original account and retries without losing other favorites', async () => {
  save('guest', { slug: 'product-1', price: 10000 }, true);
  let attempts = 0;
  server.use(
    http.put(`${API}/v1/me/wishlist/product-1`, () => {
      attempts++;
      return new HttpResponse(null, { status: attempts === 1 ? 503 : 204 });
    }),
    http.get(`${API}/v1/me/wishlist`, () => HttpResponse.json({ products: attempts > 1 ? [product(1), product(3)] : [product(3)] })),
  );
  renderRoutes(routes, '/account/wishlist', { signedIn: true });
  expect(await screen.findByText('Product 3')).toBeVisible();
  await waitFor(() => expect(attempts).toBe(1));
  expect(readSaved('guest')).toEqual([]);
  claimGuest('u2');
  expect(readSaved('u2')).toEqual([]);
  expect(readSaved('u1')[0]?.pending).toBe(true);
  fireEvent.click(await screen.findByRole('button', { name: /retry|try again/i }));
  expect(await screen.findByText('Product 1')).toBeVisible();
  expect(screen.getByText('Product 3')).toBeVisible();
  expect(readSaved('u1')).toEqual([{ slug: 'product-1', price: 10000 }]);
});

it('does not mark a guest item as saved when browser storage is blocked', async () => {
  renderRoutes([{ path: '/', element: <WishlistButton slug="product-1" price={9000} /> }]);
  const heart = screen.getByRole('button', { name: 'Save to wishlist' });
  await waitFor(() => expect(heart).toBeEnabled());
  const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  try {
    fireEvent.click(heart);
    expect(await screen.findByText(/Allow browser storage/)).toBeVisible();
    expect(heart).toHaveAttribute('aria-pressed', 'false');
  } finally {
    blocked.mockRestore();
  }
});

it('allows a guest to remove a discontinued product without losing other saves', async () => {
  server.use(http.get(`${API}/v1/catalog/products/retired`, () => HttpResponse.json({ error: { code: 'not_found', message: 'Missing' } }, { status: 404 })));
  save('guest', { slug: 'product-1', price: 8000 }, true);
  save('guest', { slug: 'retired', price: 100 }, true);
  renderRoutes(routes, '/wishlist');
  expect(await screen.findByText('This product is no longer available.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  await waitFor(() => expect(readSaved('guest')).toEqual([{ slug: 'product-1', price: 8000 }]));
  expect(screen.queryByText(/Price down/)).toBeNull();
});
