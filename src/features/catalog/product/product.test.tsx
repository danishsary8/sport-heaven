import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { BRANCHES, MEMBER, MENU, product, sessionFor } from '../../../test/fixtures';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';

setupMsw();

const variant = (id: string, size: string, color: string, availability: string, lowStockCount: number | null = null) => ({
  id,
  size,
  color,
  sku: `SKU-${id}`,
  priceCents: 27000,
  compareAtCents: null,
  availability,
  lowStockCount,
  byBranch: { sensok: availability, sonthormuk: availability === 'out' ? 'out' : 'ok' },
});

const DETAIL = {
  product: {
    ...product(1, { name: 'F50 Elite FG', slug: 'f50', brand: { slug: 'adidas', name: 'Adidas' }, priceCents: 27000 }),
    colors: [
      { name: 'Gold', swatchHex: '#D4AF37' },
      { name: 'Black', swatchHex: '#000000' },
    ],
    shortName: 'F50',
    description: 'Light and fast.',
    highlights: ['Grippy upper'],
    specs: { weightGrams: '179g' },
    attributes: {},
    isCustomizable: false,
    heroTagline: null,
    images: [
      { url: '/assets/catalog/gold.jpg', alt: 'Gold boot', colorName: 'Gold' },
      { url: '/assets/catalog/black.jpg', alt: 'Black boot', colorName: 'Black' },
    ],
    variants: [
      variant('11111111-1111-4111-8111-111111111111', 'EU 40', 'Gold', 'ok'),
      variant('22222222-2222-4222-8222-222222222222', 'EU 41', 'Gold', 'low', 2),
      variant('33333333-3333-4333-8333-333333333333', 'EU 42', 'Gold', 'out'),
      variant('44444444-4444-4444-8444-444444444444', 'EU 40', 'Black', 'ok'),
    ],
    related: [product(9, { name: 'Predator' })],
    sizeGuide: { title: 'Boot size guide', columns: ['EU', 'UK'], rows: [['40', '6']] },
  },
};

const CART_LINE = { id: 'l1', qty: 1 };
let added: unknown[] = [];
let asked: unknown[] = [];
let reviewed: unknown[] = [];

beforeEach(() => {
  added = [];
  asked = [];
  reviewed = [];
  configureApi({ baseUrl: API });
  server.use(
    http.get(`${API}/v1/catalog/menu`, () => HttpResponse.json(MENU)),
    http.get(`${API}/v1/branches`, () => HttpResponse.json(BRANCHES)),
    http.get(`${API}/v1/cart`, () => HttpResponse.json({ cart: { lines: [] } })),
    http.get(`${API}/v1/catalog/products/f50`, () => HttpResponse.json(DETAIL)),
    http.get(`${API}/v1/catalog/products/nope`, () => HttpResponse.json({ error: { code: 'not_found', message: 'Product not found' } }, { status: 404 })),
    http.get(`${API}/v1/catalog/products/f50/questions`, () =>
      HttpResponse.json({ questions: [{ id: 'q1', authorName: 'Dara', question: 'Do they run small?', answer: 'True to size.', answeredAt: '2026-11-20T00:00:00Z', createdAt: '2026-11-19T00:00:00Z' }] }),
    ),
    http.get(`${API}/v1/catalog/products/f50/reviews`, () =>
      HttpResponse.json({
        summary: { average: 4.5, count: 2, distribution: [{ stars: 5, count: 1 }, { stars: 4, count: 1 }, { stars: 3, count: 0 }, { stars: 2, count: 0 }, { stars: 1, count: 0 }] },
        reviews: [{ id: 'r1', rating: 5, title: 'Perfect', body: 'Light and grippy on the pitch.', size: 'EU 42', author: 'Sok C.', reply: 'Thanks Sok!', createdAt: '2026-11-20T00:00:00Z' }],
      }),
    ),
    http.post(`${API}/v1/auth/session`, () => HttpResponse.json(sessionFor(MEMBER))),
    http.get(`${API}/v1/me/reviews/f50`, () => HttpResponse.json({ canReview: true, review: null })),
    http.put(`${API}/v1/me/reviews/f50`, async ({ request }) => {
      reviewed.push(await request.json());
      return HttpResponse.json({ review: { id: 'r2', rating: 4, title: null, body: 'x', status: 'pending', createdAt: '2026-12-01T00:00:00Z' } });
    }),
    http.post(`${API}/v1/catalog/products/f50/questions`, async ({ request }) => {
      asked.push(await request.json());
      return HttpResponse.json({ status: 'pending' }, { status: 201 });
    }),
    http.post(`${API}/v1/cart/items`, async ({ request }) => {
      added.push(await request.json());
      return HttpResponse.json({ cart: { lines: [CART_LINE] } });
    }),
  );
});

describe('product page', () => {
  it('shows the review summary and reviews, and asks guests to sign in to review', async () => {
    renderRoutes(routes, '/p/f50');
    const section = await screen.findByRole('region', { name: 'Reviews' });
    expect(await within(section).findByText('4.5')).toBeTruthy();
    expect(within(section).getByText('Light and grippy on the pitch.')).toBeTruthy();
    expect(within(section).getByText(/Bought size EU 42/)).toBeTruthy();
    expect(within(section).getByText('Thanks Sok!')).toBeTruthy();
    expect(within(section).getByRole('link', { name: 'Sign in to review this product' })).toBeTruthy();
  });

  it('lets a customer who bought it send a review', async () => {
    renderRoutes(routes, '/p/f50', { signedIn: true });
    const section = await screen.findByRole('region', { name: 'Reviews' });
    fireEvent.click(await within(section).findByRole('button', { name: 'Write a review' }));
    fireEvent.click(within(section).getByRole('button', { name: 'Send review' }));
    expect(await within(section).findByText('Choose a star rating.')).toBeTruthy();
    fireEvent.click(within(section).getByLabelText('4 stars'));
    fireEvent.change(within(section).getByLabelText('Your review'), { target: { value: 'Great boots, true to size.' } });
    fireEvent.click(within(section).getByRole('button', { name: 'Send review' }));
    await waitFor(() => expect(reviewed).toEqual([{ rating: 4, body: 'Great boots, true to size.' }]));
    expect(await within(section).findByText(/Thanks! Your review will appear/)).toBeTruthy();
  });

  it('offers a Telegram alert for a sold-out size and opens the bot link', async () => {
    const opened: string[] = [];
    const realOpen = window.open;
    window.open = ((url: string) => (opened.push(url), null)) as typeof window.open;
    server.use(
      http.post(`${API}/v1/catalog/variants/33333333-3333-4333-8333-333333333333/alert`, () =>
        HttpResponse.json({ available: true, url: 'https://t.me/SportHeavenBot?start=a_x' }, { status: 201 }),
      ),
    );
    renderRoutes(routes, '/p/f50');
    fireEvent.click(await screen.findByRole('button', { name: /Sold out in your size\?/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Notify me on Telegram (EU 42)' }));
    await waitFor(() => expect(opened).toEqual(['https://t.me/SportHeavenBot?start=a_x']));
    expect((await screen.findByRole('link', { name: 'Open Telegram' })).getAttribute('href')).toBe('https://t.me/SportHeavenBot?start=a_x');
    window.open = realOpen;
  });

  it('goes back to the page the shopper came from', async () => {
    const { router } = renderRoutes(routes, '/shop?brand=adidas');
    await router.navigate('/p/f50');
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop'));
    expect(router.state.location.search).toBe('?brand=adidas');
  });

  it("goes to the product's category when the page was opened directly", async () => {
    const { router } = renderRoutes(routes, '/p/f50');
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/c/${DETAIL.product.category}`));
  });

  it('says honestly that the product is a Grade A replica, and keeps the brand out of the search-engine data', async () => {
    renderRoutes(routes, '/p/f50');
    const badges = await screen.findByRole('list', { name: 'Highlights' });
    expect(within(badges).getByText('Grade A replica')).toBeTruthy();
    const note = screen.getByRole('link', { name: /A high-quality copy, not an official product of the club or brand/ });
    expect(note).toHaveAttribute('href', '/help/about');
    const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(ld.brand).toBeUndefined();
    expect(ld.name).toBe('F50 Elite FG');
  });

  it('shows sizes as a radio group, crosses out sold-out sizes and waits for a size', async () => {
    renderRoutes(routes, '/p/f50');
    expect(await screen.findByRole('heading', { level: 1, name: 'F50 Elite FG' })).toBeTruthy();
    const sizes = screen.getByRole('radiogroup', { name: 'Size' });
    expect(within(sizes).getByRole('radio', { name: /EU 42/ })).toBeDisabled();
    const add = screen.getAllByRole('button', { name: 'Add to bag' })[0]!;
    expect(add).toBeDisabled();
    fireEvent.click(within(sizes).getByRole('radio', { name: /EU 41/ }));
    expect(screen.getAllByText('Only 2 left').length).toBeGreaterThan(0);
    expect(add).toBeEnabled();
  });

  it('adds the chosen size to the bag and updates the count', async () => {
    renderRoutes(routes, '/p/f50');
    const sizes = await screen.findByRole('radiogroup', { name: 'Size' });
    fireEvent.click(within(sizes).getByRole('radio', { name: /EU 40/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Add to bag' })[0]!);
    expect(await screen.findByText('Added to bag')).toBeTruthy();
    expect(added).toEqual([{ variantId: '11111111-1111-4111-8111-111111111111', qty: 1 }]);
    expect(await screen.findByRole('link', { name: 'Bag, 1 items' })).toBeTruthy();
  });

  it('shows which stores have the chosen size', async () => {
    renderRoutes(routes, '/p/f50');
    const sizes = await screen.findByRole('radiogroup', { name: 'Size' });
    fireEvent.click(within(sizes).getByRole('radio', { name: /EU 40/ }));
    const stores = screen.getByRole('region', { name: 'In our stores' });
    expect(await within(stores).findByText('Sen Sok')).toBeTruthy();
  });

  it('switches colour and keeps it in the URL', async () => {
    const { router } = renderRoutes(routes, '/p/f50');
    fireEvent.click(await screen.findByRole('radio', { name: 'Black' }));
    await waitFor(() => expect(router.state.location.search).toBe('?color=Black'));
    expect(screen.getAllByRole('img', { name: 'Black boot' }).length).toBeGreaterThan(0);
  });

  it('lists answered questions and sends a new one for review', async () => {
    renderRoutes(routes, '/p/f50');
    expect(await screen.findByText('Do they run small?')).toBeTruthy();
    expect(screen.getByText('True to size.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Sokha' } });
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Is there a wide fit?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send question' }));
    expect(await screen.findByText(/We'll answer here/)).toBeTruthy();
    expect(asked).toEqual([{ authorName: 'Sokha', question: 'Is there a wide fit?' }]);
  });

  it('adds a size from a product card with quick add, without opening the product', async () => {
    server.use(http.get(`${API}/v1/catalog/products/product-9`, () => HttpResponse.json({ product: { ...DETAIL.product, slug: 'product-9', name: 'Predator' } })));
    renderRoutes(routes, '/p/f50');
    const related = await screen.findByRole('region', { name: 'You may also like' });
    fireEvent.click(within(related).getByRole('button', { name: 'Quick add Predator' }));
    const picker = await screen.findByRole('dialog', { name: 'Choose a size for Predator' });
    expect(await within(picker).findByRole('radio', { name: /EU 42/ })).toBeDisabled();
    expect(within(picker).getByRole('button', { name: 'Choose a size first' })).toBeDisabled();
    fireEvent.click(within(picker).getByRole('radio', { name: 'EU 40' }));
    fireEvent.click(within(picker).getByRole('button', { name: 'Add size EU 40 to bag' }));
    await waitFor(() => expect(added).toEqual([{ variantId: '11111111-1111-4111-8111-111111111111', qty: 1 }]));
    expect(await screen.findByText('Added to bag')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Choose a size for Predator' })).toBeNull());
  });

  it('says when a product does not exist', async () => {
    renderRoutes(routes, '/p/nope');
    expect(await screen.findByRole('heading', { name: "This product isn't available" })).toBeTruthy();
  });
});

it('opens a phone size sheet, keeps unavailable sizes disabled and restores focus on close', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('pointer: coarse'), addEventListener() {}, removeEventListener() {},
  }));
  try {
    server.use(http.get(`${API}/v1/catalog/products/product-9`, () => HttpResponse.json({ product: { ...DETAIL.product, slug: 'product-9', name: 'Predator' } })));
    renderRoutes(routes, '/p/f50');
    const trigger = await screen.findByRole('button', { name: 'Quick add Predator' });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Choose a size' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(await within(dialog).findByRole('radio', { name: /EU 42/ })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'EU 40' }));
    expect(within(dialog).getByRole('button', { name: 'Add size EU 40 to bag' })).toBeEnabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(added).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
