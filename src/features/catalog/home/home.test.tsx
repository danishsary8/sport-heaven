import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { BRANCHES, MENU, product, sessionFor } from '../../../test/fixtures';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';

setupMsw();

const HOME = {
  sections: [
    { id: 'h', type: 'hero', payload: { title: 'Matchday gear for Phnom Penh', subtitle: 'Boots and kits', link: { collection: 'new-arrivals' }, imagePath: null } },
    { id: 'r', type: 'product_rail', payload: { title: 'New arrivals', query: { tag: ['new'], sort: 'new' }, products: [product(1), product(2)] } },
    { id: 'g', type: 'category_grid', payload: { title: 'Shop by category', categories: ['boots', 'jerseys'] } },
    { id: 'b', type: 'brand_row', payload: { title: 'Brands', brands: ['nike', 'puma'] } },
  ],
};

beforeEach(() => {
  configureApi({ baseUrl: API });
  server.use(
    http.get(`${API}/v1/catalog/menu`, () => HttpResponse.json(MENU)),
    http.get(`${API}/v1/branches`, () => HttpResponse.json(BRANCHES)),
    http.get(`${API}/v1/cart`, () => HttpResponse.json({ cart: { lines: [] } })),
    http.get(`${API}/v1/catalog/home`, () => HttpResponse.json(HOME)),
  );
});

describe('home page', () => {
  it('renders the sections the API sends, in order', async () => {
    renderRoutes(routes, '/');
    // The carousel opens on the first campaign slide; the API's hero follows the campaign slides.
    expect(await screen.findByRole('heading', { level: 1, name: 'Wear your nation' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Go to slide 7' }));
    expect(screen.getByRole('heading', { name: 'Matchday gear for Phnom Penh' })).toBeTruthy();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Shop new arrivals' })).toHaveAttribute('href', '/collections/new-arrivals');

    const rail = await screen.findByRole('region', { name: 'New arrivals' });
    expect(within(rail).getByRole('link', { name: /Product 2/ })).toHaveAttribute('href', '/p/product-2');
    expect(within(rail).getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/shop?tag=new&sort=new');

    const grid = screen.getByRole('region', { name: 'Shop by category' });
    expect(await within(grid).findByRole('link', { name: /Jerseys/ })).toHaveAttribute('href', '/c/jerseys');

    const brands = screen.getByRole('region', { name: 'Brands' });
    expect(await within(brands).findByRole('link', { name: 'Puma' })).toHaveAttribute('href', '/brands/puma');
  });

  it("shows the Cambodia home jersey's current main photo on the Jerseys tile, and the built-in photo if it cannot load", async () => {
    server.use(
      http.get(`${API}/v1/catalog/products/cambodia-national-team-home-jersey-varaman`, () =>
        HttpResponse.json({ product: { ...product(9), imageUrl: 'https://api.test/v1/media/1ab9d92d-f03a-4bc3-bc8a-fa22029d0b28.webp' } }),
      ),
    );
    renderRoutes(routes, '/');
    const grid = await screen.findByRole('region', { name: 'Shop by category' });
    const tile = await within(grid).findByRole('link', { name: /Jerseys/ });
    await waitFor(() => expect(tile.querySelector('img')!.getAttribute('src')).toBe('https://api.test/v1/media/1ab9d92d-f03a-4bc3-bc8a-fa22029d0b28.webp'));
  });

  it('keeps the built-in Jerseys photo when the product cannot load', async () => {
    server.use(http.get(`${API}/v1/catalog/products/cambodia-national-team-home-jersey-varaman`, () => HttpResponse.json({ error: { code: 'not_found', message: 'x' } }, { status: 404 })));
    renderRoutes(routes, '/');
    const grid = await screen.findByRole('region', { name: 'Shop by category' });
    const tile = await within(grid).findByRole('link', { name: /Jerseys/ });
    await new Promise((r) => setTimeout(r, 50));
    expect(tile.querySelector('img')!.getAttribute('src')).toBe('/assets/catalog/jersey_cambodia_blue_1795112605589.jpg');
  });

  it('shows the stores with pickup', async () => {
    renderRoutes(routes, '/');
    const strip = await screen.findByRole('region', { name: 'Pick up from our stores' });
    expect(await within(strip).findByText('Sonthormuk')).toBeTruthy();
  });

  it('still renders when a section payload is malformed or of an unknown type', async () => {
    server.use(
      http.get(`${API}/v1/catalog/home`, () =>
        HttpResponse.json({
          sections: [
            { id: 'h', type: 'hero', payload: { title: 'Matchday gear', link: 'not-an-object' } },
            { id: 'g', type: 'category_grid', payload: { title: 'Shop by category', categories: 'boots' } },
            { id: 'x', type: 'video_wall', payload: {} },
          ],
        }),
      ),
    );
    renderRoutes(routes, '/');
    fireEvent.click(await screen.findByRole('button', { name: 'Go to slide 7' }));
    expect(screen.getByRole('heading', { name: 'Matchday gear' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Shop now' })).toHaveAttribute('href', '/shop');
    expect(screen.queryByRole('region', { name: 'Shop by category' })).toBeNull();
    expect(await screen.findByRole('region', { name: 'Pick up from our stores' })).toBeTruthy();
  });

  it('shows the campaign and live listing before curated sections respond', async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    server.use(http.get(`${API}/v1/catalog/home`, async () => {
      await pending;
      return HttpResponse.json(HOME);
    }));
    server.use(http.get(`${API}/v1/catalog/products`, () => HttpResponse.json({ products: [product(3)], total: 1, page: 1, pageSize: 24 })));
    renderRoutes(routes, '/');
    try {
      expect(await screen.findByRole('heading', { level: 1, name: 'Wear your nation' })).toBeTruthy();
      expect(await screen.findByRole('region', { name: 'Shop products' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    } finally {
      release();
    }
    expect(await screen.findByRole('region', { name: 'New arrivals' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Shop products' })).toBeNull();
  });

  it('offers a retry when the home sections cannot load', async () => {
    server.use(http.get(`${API}/v1/catalog/home`, () => HttpResponse.json({ error: { code: 'internal', message: 'Busy' } }, { status: 500 })));
    renderRoutes(routes, '/');
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

it('personalizes from tab history, skipping bag items and avoiding repeated picks in collections', async () => {
  sessionStorage.setItem('sport.recentProducts.v1', JSON.stringify([{ slug: 'product-1', name: 'Boot', imageUrl: null, category: 'boots', brandSlug: 'nike' }]));
  server.use(
    http.get(`${API}/v1/cart`, () => HttpResponse.json({ cart: { lines: [{ productSlug: 'product-2', qty: 1 }] } })),
    http.get(`${API}/v1/catalog/home`, () => HttpResponse.json({ sections: [
      { id: 'r', type: 'product_rail', payload: { title: 'New arrivals', products: [1, 2, 3, 4].map((id) => product(id)) } },
    ] })),
  );
  renderRoutes(routes, '/');
  const picks = await screen.findByRole('region', { name: 'Picked for you' });
  expect(within(picks).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/p/product-3', '/p/product-4']);
  const original = screen.getByRole('region', { name: 'New arrivals' });
  expect(within(original).queryByText('Product 3')).toBeNull();
  expect(within(original).getByText('Product 1')).toBeVisible();
});

it('uses the signed-in wishlist without requesting it again and keeps the rail stable after saving', async () => {
  let reads = 0;
  const items = [product(1)];
  server.use(
    http.post(`${API}/v1/auth/session`, () => HttpResponse.json(sessionFor())),
    http.get(`${API}/v1/me/wishlist`, () => {
      reads++;
      return HttpResponse.json({ products: items });
    }),
    http.put(`${API}/v1/me/wishlist/product-2`, () => {
      items.push(product(2));
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${API}/v1/catalog/home`, () => HttpResponse.json({ sections: [
      { id: 'r', type: 'product_rail', payload: { title: 'Best sellers', products: [1, 2, 3].map((id) => product(id)) } },
    ] })),
  );
  renderRoutes(routes, '/', { signedIn: true });
  const picks = await screen.findByRole('region', { name: 'Picked for you' });
  expect(reads).toBe(1);
  expect(within(picks).queryByText('Product 1')).toBeNull();
  fireEvent.click(within(picks).getByRole('button', { name: 'Save to wishlist: Product 2' }));
  expect(await within(picks).findByRole('button', { name: 'Remove Product 2 from your wishlist' })).toBeVisible();
  expect(reads).toBe(2);
});
