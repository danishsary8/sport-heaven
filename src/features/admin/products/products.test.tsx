import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { MEMBER, product } from '../../../test/fixtures';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';

setupMsw();

const PID = 'f408daf5-756f-4457-8ebf-dd5e5e6eec7c';
const VID = '60981c81-5e86-4baf-84e2-cddd1b9083db';
const LIST = { brandName: 'Adidas', categorySlug: 'boots', imageUrl: '/assets/catalog/pred.jpg', hoverImageUrl: null, imageCount: 1, priceMinCents: 25500, priceMaxCents: 25500, variantCount: 1, onHand: 7 };
const ROW = { id: PID, slug: 'predator', brandId: 'b1', categoryId: 'c1', nameI18n: { en: 'Predator Elite FG' }, status: 'active', isCustomizable: false, updatedAt: '2026-11-26T08:00:00Z' };
const PID2 = 'a1b2c3d4-0000-4000-8000-000000000002';
const ROW2 = { ...ROW, id: PID2, slug: 'copa', nameI18n: { en: 'Copa Pure FG' }, status: 'draft', ...LIST, imageUrl: '/assets/catalog/copa.jpg', hoverImageUrl: '/assets/catalog/copa-2.jpg', imageCount: 2, priceMinCents: 18000, priceMaxCents: 21000, variantCount: 8, onHand: 0 };
const PRODUCT = {
  ...ROW,
  shortNameI18n: null,
  descriptionI18n: { en: 'Grip.' },
  highlights: ['Fold-over tongue'],
  specs: {},
  attributes: {},
  flags: {},
  heroTagline: null,
  colors: [{ id: 'col1', name: 'Red', swatchHex: '#D81E2B', sort: 0 }],
  variants: [{ id: VID, colorId: 'col1', sizeLabel: 'EU 39', sizeSort: 390, sku: 'PRED-EU39', priceCents: 25500, compareAtCents: 28000, status: 'active' }],
  images: [{ id: 'img1', colorId: 'col1', path: 'catalog/pred.jpg', url: '/assets/catalog/pred.jpg', alt: 'Predator', sort: 0 }],
};

let calls: { method: string; url: string; body: unknown }[] = [];
const rec = async (request: Request) => {
  const text = await request.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* csv */
  }
  calls.push({ method: request.method, url: request.url.replace(API, ''), body });
};

beforeEach(() => {
  calls = [];
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('admin'),
    http.get(`${API}/v1/admin/products`, () => HttpResponse.json({ products: [{ ...ROW, ...LIST }, ROW2], total: 2, page: 1, pageSize: 50 })),
    http.get(`${API}/v1/admin/products/export.csv`, async ({ request }) => (await rec(request), new HttpResponse('sku,price_usd\nPRED-EU39,255.00', { headers: { 'content-type': 'text/csv' } }))),
    http.put(`${API}/v1/admin/products/:id/prices`, async ({ request }) => (await rec(request), HttpResponse.json({ product: PRODUCT }))),
    http.get(`${API}/v1/admin/products/subtypes`, () => HttpResponse.json({ groups: [] })),
    http.get(`${API}/v1/admin/settings`, () => HttpResponse.json({ settings: { price_rounding: { endInNinety: true } } })),
    http.get(`${API}/v1/admin/products/:id`, () => HttpResponse.json({ product: PRODUCT })),
    http.get(`${API}/v1/admin/brands`, () => HttpResponse.json({ brands: [{ id: 'b1', slug: 'adidas', name: 'Adidas' }] })),
    http.get(`${API}/v1/admin/categories`, () => HttpResponse.json({ categories: [{ id: 'c1', slug: 'boots', nameI18n: { en: 'Boots' } }] })),
    http.patch(`${API}/v1/admin/products/:id`, async ({ request }) => (await rec(request), HttpResponse.json({ product: PRODUCT }))),
    http.put(`${API}/v1/admin/products/:id/variants/:vid`, async ({ request }) => (await rec(request), HttpResponse.json({ variant: PRODUCT.variants[0] }))),
    http.post(`${API}/v1/admin/products`, async ({ request }) => (await rec(request), HttpResponse.json({ product: { ...PRODUCT, id: 'new-id' } }, { status: 201 }))),
    http.post(`${API}/v1/admin/media`, async ({ request }) => {
      calls.push({ method: 'POST', url: '/v1/admin/media', body: request.headers.get('content-type') });
      return HttpResponse.json({ path: 'media/0b7e2f4c-1111-4222-8333-444455556666.png', url: 'http://api.test/v1/media/0b7e2f4c-1111-4222-8333-444455556666.png' }, { status: 201 });
    }),
    http.put(`${API}/v1/admin/products/:id/images`, async ({ request }) => (await rec(request), HttpResponse.json({ product: PRODUCT }))),
    http.post(`${API}/v1/admin/products/import`, async ({ request }) => {
      await rec(request);
      const apply = new URL(request.url).searchParams.get('apply') === 'true';
      return HttpResponse.json({ applied: apply, changes: [{ sku: 'PRED-EU39', field: 'price_usd', from: '255.00', to: '240.00' }], errors: [] });
    }),
  );
});

describe('admin products', () => {
  it('lists products with links to edit them', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    expect(await screen.findByRole('link', { name: /Predator Elite FG/ }, { timeout: 4000 })).toHaveAttribute('href', `/admin/products/${PID}`);
  });

  it('shows each product with its price range, stock and a warning when it lacks a second photo', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    const pred = await screen.findByRole('row', { name: /Predator Elite FG/ });
    expect(pred).toHaveTextContent('$255.00');
    expect(pred).toHaveTextContent('7 in stock');
    expect(within(pred).getByText('Needs a 2nd photo')).toBeTruthy();
    const copa = screen.getByRole('row', { name: /Copa Pure FG/ });
    expect(copa).toHaveTextContent('$180.00 – $210.00');
    expect(copa).toHaveTextContent('Out of stock');
    expect(within(copa).queryByText('Needs a 2nd photo')).toBeNull();
  });

  it('changes the status of the selected products in one go', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Predator Elite FG' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Copa Pure FG' }));
    const bar = screen.getByRole('region', { name: '2 selected' });
    fireEvent.click(within(bar).getByRole('button', { name: 'Make draft' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(2));
    expect(calls).toContainEqual({ method: 'PATCH', url: `/v1/admin/products/${PID}`, body: { status: 'draft' } });
    expect(calls).toContainEqual({ method: 'PATCH', url: `/v1/admin/products/${PID2}`, body: { status: 'draft' } });
    expect(await screen.findByText('2 products set to draft')).toBeTruthy();
  });

  it('starts a % sale on the selected products', async () => {
    server.use(
      http.post(`${API}/v1/admin/products/bulk`, async ({ request }) => (await rec(request), HttpResponse.json({ action: 'sale', products: 2, changed: 4 }))),
      http.get(`${API}/v1/admin/taxonomy`, () => HttpResponse.json({ brands: [{ slug: 'adidas', name: 'Adidas' }], categories: [{ slug: 'boots', name: { en: 'Boots' } }] })),
    );
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Predator Elite FG' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Copa Pure FG' }));
    fireEvent.click(within(screen.getByRole('region', { name: '2 selected' })).getByRole('button', { name: 'Sale, move, labels' }));
    fireEvent.change(await screen.findByLabelText('Percent off'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start sale' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', url: '/v1/admin/products/bulk', body: { action: 'sale', percent: 25, ids: [PID, PID2] } }));
    expect(await screen.findByText('25% off 2 products')).toBeTruthy();
  });

  it('after a bulk change, keeps only the rows that failed ticked', async () => {
    server.use(
      http.patch(`${API}/v1/admin/products/${PID2}`, () => HttpResponse.json({ error: { code: 'invalid', message: 'Needs a price' } }, { status: 422 })),
    );
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Predator Elite FG' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Copa Pure FG' }));
    fireEvent.click(within(screen.getByRole('region', { name: '2 selected' })).getByRole('button', { name: 'Make draft' }));
    expect(await screen.findByRole('region', { name: '1 selected' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Select Copa Pure FG' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Select Predator Elite FG' })).not.toBeChecked();
  });

  it('sets one price for every size of all the ticked products', async () => {
    const { queryClient, router } = renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Predator Elite FG' }));
    const key = ['me', 'wishlist', MEMBER.id, 'en'];
    queryClient.setQueryData(key, { products: [product(5, { priceCents: 25500 })] });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Copa Pure FG' }));
    const bar = screen.getByRole('region', { name: '2 selected' });
    fireEvent.change(within(bar).getByLabelText('New price for the selected products'), { target: { value: '11.90' } });
    fireEvent.click(within(bar).getByRole('button', { name: 'Set price' }));
    await waitFor(() => expect(calls.filter((c) => c.url.endsWith('/prices'))).toHaveLength(2));
    expect(calls).toContainEqual({ method: 'PUT', url: `/v1/admin/products/${PID}/prices`, body: { priceCents: 1190, compareAtCents: null } });
    expect(calls).toContainEqual({ method: 'PUT', url: `/v1/admin/products/${PID2}/prices`, body: { priceCents: 1190, compareAtCents: null } });
    expect(await screen.findByText('2 products now $11.90')).toBeTruthy();

    server.use(http.get(`${API}/v1/me/wishlist`, () => HttpResponse.json({ products: [product(5, { priceCents: 1190 })] })));
    await act(async () => { await router.navigate('/account/wishlist'); });
    await waitFor(() => expect(queryClient.getQueryData(key)).toMatchObject({ products: [{ priceCents: 1190 }] }));
  });

  it('exports just the ticked products', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    renderRoutes(routes, '/admin/products?category=boots', { signedIn: true });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Predator Elite FG' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Copa Pure FG' }));
    fireEvent.click(within(screen.getByRole('region', { name: '2 selected' })).getByRole('button', { name: 'Export' }));
    await waitFor(() => expect(calls.find((c) => c.url.startsWith('/v1/admin/products/export.csv'))).toBeTruthy());
    const params = new URL(`http://x${calls.find((c) => c.url.startsWith('/v1/admin/products/export.csv'))!.url}`).searchParams;
    expect(Object.fromEntries(params)).toEqual({ format: 'products', ids: `${PID},${PID2}` });
    expect(screen.getByRole('region', { name: '2 selected' })).toBeTruthy();
  });

  it('deletes the ticked products after confirming, and explains the ones that have orders', async () => {
    server.use(
      http.delete(`${API}/v1/admin/products/:id`, async ({ request, params }) => {
        await rec(request);
        return params.id === PID2
          ? HttpResponse.json({ error: { code: 'product_has_orders', message: 'This product has orders, so it cannot be deleted. Archive it instead.' } }, { status: 409 })
          : new HttpResponse(null, { status: 204 });
      }),
    );
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Predator Elite FG' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Copa Pure FG' }));
    fireEvent.click(within(screen.getByRole('region', { name: '2 selected' })).getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete 2 products?' });
    expect(calls.filter((c) => c.method === 'DELETE')).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete 2 products' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(2));
    expect(await screen.findByText('1 product deleted')).toBeTruthy();
    expect(await screen.findByText(/1 could not be deleted: This product has orders/)).toBeTruthy();
    // Only the product that could not be deleted stays ticked.
    expect(await screen.findByRole('region', { name: '1 selected' })).toBeTruthy();
  });

  it('deletes nothing when the confirmation is cancelled', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Predator Elite FG' }));
    fireEvent.click(within(screen.getByRole('region', { name: '1 selected' })).getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete 1 product?' })).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.filter((c) => c.method === 'DELETE')).toEqual([]);
  });

  it('restocks every size of the ticked products by the same amount, at the chosen store', async () => {
    server.use(
      http.get(`${API}/v1/admin/products/${PID2}`, () =>
        HttpResponse.json({
          product: {
            ...PRODUCT,
            id: PID2,
            variants: [
              { ...PRODUCT.variants[0], id: 'v2-41', sizeLabel: 'EU 41', sku: 'COPA-41' },
              { ...PRODUCT.variants[0], id: 'v2-42', sizeLabel: 'EU 42', sku: 'COPA-42', status: 'inactive' },
            ],
          },
        }),
      ),
      http.post(`${API}/v1/admin/stock/restock`, async ({ request }) => {
        await rec(request);
        return HttpResponse.json({ refId: 'r1', sizes: 2, units: 10 });
      }),
    );
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Predator Elite FG' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Copa Pure FG' }));
    fireEvent.click(within(screen.getByRole('region', { name: '2 selected' })).getByRole('button', { name: 'Restock' }));
    const dialog = await screen.findByRole('dialog', { name: 'Restock 2 products' });
    // Sizes switched off in the shop are left out.
    expect(await within(dialog).findByText('Adds 1 to each of 2 sizes (2 units) at Sen Sok.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Store'), { target: { value: 'sonthormuk' } });
    fireEvent.change(within(dialog).getByLabelText('Add to each size'), { target: { value: '5' } });
    fireEvent.change(within(dialog).getByLabelText('Note (optional)'), { target: { value: 'Invoice 12' } });
    expect(within(dialog).getByText('Adds 5 to each of 2 sizes (10 units) at Sonthormuk.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restock 2 sizes' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/v1/admin/stock/restock')).toBeTruthy());
    expect(calls.find((c) => c.url === '/v1/admin/stock/restock')!.body).toEqual({
      branchId: 'sonthormuk',
      lines: [
        { variantId: VID, qty: 5 },
        { variantId: 'v2-41', qty: 5 },
      ],
      note: 'Invoice 12',
    });
    expect(await screen.findByText('Added 5 to 2 sizes (10 units) at Sonthormuk')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('searches as you type, without pressing Enter', async () => {
    const asked: URLSearchParams[] = [];
    server.use(
      http.get(`${API}/v1/admin/products`, ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ products: [{ ...ROW, ...LIST }], total: 1, page: 1, pageSize: 50 });
      }),
    );
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search products' }), { target: { value: 'pred' } });
    await waitFor(() => expect(asked.some((sp) => sp.get('q') === 'pred')).toBe(true));
  });

  it('filters by a sub-type of the chosen category, and the export follows it', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    const asked: URLSearchParams[] = [];
    server.use(
      http.get(`${API}/v1/admin/products`, ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ products: [{ ...ROW, ...LIST }], total: 1, page: 1, pageSize: 50 });
      }),
      http.get(`${API}/v1/admin/products/subtypes`, () =>
        HttpResponse.json({
          groups: [
            { key: 'league', title: 'League', options: [{ value: 'Premier League', label: 'Premier League', count: 7 }] },
            { key: 'season', title: 'Season', options: [{ value: '2026/27', label: '2026–2027', count: 41 }, { value: '2002', label: '2002', count: 1 }] },
          ],
        }),
      ),
    );
    const { router } = renderRoutes(routes, '/admin/products?category=jerseys', { signedIn: true });
    const type = await screen.findByRole('combobox', { name: 'Type' });
    await within(type).findByRole('option', { name: '2026–2027 (41)' });
    expect(within(type).getByRole('group', { name: 'Season' })).toBeTruthy();
    fireEvent.change(type, { target: { value: 'season=2026/27' } });
    await waitFor(() => expect(asked.at(-1)!.get('season')).toBe('2026/27'));
    expect(asked.at(-1)!.get('category')).toBe('jerseys');
    // Another sub-type replaces the first.
    fireEvent.change(type, { target: { value: 'league=Premier League' } });
    await waitFor(() => expect(asked.at(-1)!.get('league')).toBe('Premier League'));
    expect(asked.at(-1)!.get('season')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Export products (CSV)' }));
    await waitFor(() => expect(calls.find((c) => c.url.startsWith('/v1/admin/products/export.csv'))).toBeTruthy());
    expect(new URL(`http://x${calls.find((c) => c.url.startsWith('/v1/admin/products/export.csv'))!.url}`).searchParams.get('league')).toBe('Premier League');
    // A new category clears the sub-type.
    fireEvent.change(screen.getByRole('combobox', { name: 'Category' }), { target: { value: '' } });
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.queryByRole('combobox', { name: 'Type' })).toBeNull();
  });

  it('filters by brand (to find every product of one brand quickly), and the export follows it', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    const asked: URLSearchParams[] = [];
    server.use(
      http.get(`${API}/v1/admin/products`, ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ products: [{ ...ROW, ...LIST }], total: 1, page: 1, pageSize: 50 });
      }),
    );
    renderRoutes(routes, '/admin/products', { signedIn: true });
    const brand = await screen.findByRole('combobox', { name: 'Brand' });
    await within(brand).findByRole('option', { name: 'Adidas' });
    fireEvent.change(brand, { target: { value: 'adidas' } });
    await waitFor(() => expect(asked.at(-1)!.get('brand')).toBe('adidas'));
    fireEvent.click(screen.getByRole('button', { name: 'Export products (CSV)' }));
    await waitFor(() => expect(calls.find((c) => c.url.startsWith('/v1/admin/products/export.csv'))).toBeTruthy());
    expect(new URL(`http://x${calls.find((c) => c.url.startsWith('/v1/admin/products/export.csv'))!.url}`).searchParams.get('brand')).toBe('adidas');
  });

  it('saves a price exactly as typed when the .90 rule is off, and says which rule is on', async () => {
    server.use(http.get(`${API}/v1/admin/settings`, () => HttpResponse.json({ settings: { price_rounding: { endInNinety: false } } })));
    renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const sizes = await screen.findByRole('region', { name: 'Sizes and prices' });
    expect(await within(sizes).findByText('Prices are saved exactly as typed.')).toBeTruthy();
    expect(within(sizes).getByRole('link', { name: 'Change in Settings' })).toHaveAttribute('href', '/admin/settings');
    const row = within(sizes).getByRole('listitem', { name: /EU 39/ });
    fireEvent.change(within(row).getByLabelText('Price EU 39'), { target: { value: '0.01' } });
    fireEvent.click(within(row).getByRole('button', { name: 'Save EU 39' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PUT', url: `/v1/admin/products/${PID}/variants/${VID}`, body: { priceCents: 1 } }));
  });

  it('says prices end in .90 when the rule is on', async () => {
    renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const sizes = await screen.findByRole('region', { name: 'Sizes and prices' });
    expect(await within(sizes).findByText('Prices end in .90: $12.00 is saved as $11.90.')).toBeTruthy();
  });

  it('changes one product status right from the list', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.change(await screen.findByRole('combobox', { name: 'Status of Copa Pure FG' }), { target: { value: 'active' } });
    await waitFor(() => expect(calls).toEqual([{ method: 'PATCH', url: `/v1/admin/products/${PID2}`, body: { status: 'active' } }]));
  });

  it('saves product fields and a size price', async () => {
    renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const name = await screen.findByLabelText('Name (English)');
    fireEvent.change(name, { target: { value: 'Predator 25 Elite FG' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save product' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PATCH', url: `/v1/admin/products/${PID}`, body: { name: { en: 'Predator 25 Elite FG' } } }));
    const row = screen.getByRole('listitem', { name: /PRED-EU39/ });
    fireEvent.change(within(row).getByLabelText('Price EU 39'), { target: { value: '240.00' } });
    fireEvent.click(within(row).getByRole('button', { name: 'Save EU 39' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PUT', url: `/v1/admin/products/${PID}/variants/${VID}`, body: { priceCents: 23990 } }));
  });

  it('shows the main and hover photo slots, and a shop preview', async () => {
    renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const photos = await screen.findByRole('region', { name: 'Photos' });
    expect(within(photos).getByRole('group', { name: 'Main photo' })).toBeTruthy();
    expect(within(photos).getByRole('group', { name: 'Hover photo (second pose)' })).toHaveTextContent('Add the second pose');
    expect(screen.getByRole('region', { name: 'Shop preview' })).toHaveTextContent('Predator Elite FG');
  });

  it('uploads a second pose and saves the photos in order', async () => {
    renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const photos = await screen.findByRole('region', { name: 'Photos' });
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'side.png', { type: 'image/png' });
    fireEvent.change(within(photos).getByLabelText('Add photos'), { target: { files: [file] } });
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', url: '/v1/admin/media', body: 'image/png' }));
    expect(await within(photos).findByRole('group', { name: 'Hover photo (second pose)' })).not.toHaveTextContent('Add the second pose');
    fireEvent.click(within(photos).getByRole('button', { name: 'Save photos' }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PUT',
        url: `/v1/admin/products/${PID}/images`,
        body: { images: [{ path: 'catalog/pred.jpg', color: 'Red', alt: 'Predator' }, { path: 'media/0b7e2f4c-1111-4222-8333-444455556666.png' }] },
      }),
    );
  });

  it('makes another photo the main one', async () => {
    renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const photos = await screen.findByRole('region', { name: 'Photos' });
    fireEvent.change(within(photos).getByLabelText('Add photos'), { target: { files: [new File(['x'], 'b.png', { type: 'image/png' })] } });
    const hover = await within(photos).findByRole('group', { name: 'Hover photo (second pose)' });
    await waitFor(() => expect(hover).not.toHaveTextContent('Add the second pose'));
    fireEvent.click(within(hover).getByRole('button', { name: 'Swap with main photo' }));
    fireEvent.click(within(photos).getByRole('button', { name: 'Save photos' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT' && c.url.endsWith('/images'))?.body).toEqual({ images: [{ path: 'media/0b7e2f4c-1111-4222-8333-444455556666.png' }, { path: 'catalog/pred.jpg', color: 'Red', alt: 'Predator' }] }));
  });

  it('makes the third photo the main one in one step', async () => {
    let n = 0;
    server.use(
      http.post(`${API}/v1/admin/media`, () => {
        n += 1;
        return HttpResponse.json({ path: `media/new-${n}.png`, url: `http://api.test/v1/media/new-${n}.png` }, { status: 201 });
      }),
    );
    renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const photos = await screen.findByRole('region', { name: 'Photos' });
    const add = within(photos).getByLabelText('Add photos');
    fireEvent.change(add, { target: { files: [new File(['x'], 'b.png', { type: 'image/png' })] } });
    await waitFor(() => expect(n).toBe(1));
    fireEvent.change(add, { target: { files: [new File(['y'], 'c.png', { type: 'image/png' })] } });
    const make = await within(photos).findByRole('button', { name: 'Make main photo' });
    fireEvent.click(make);
    fireEvent.click(within(photos).getByRole('button', { name: 'Save photos' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PUT' && c.url.endsWith('/images'))?.body).toEqual({
        images: [{ path: 'media/new-2.png' }, { path: 'catalog/pred.jpg', color: 'Red', alt: 'Predator' }, { path: 'media/new-1.png' }],
      }),
    );
  });

  it('refuses files that are not photos before uploading', async () => {
    renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const photos = await screen.findByRole('region', { name: 'Photos' });
    fireEvent.change(within(photos).getByLabelText('Add photos'), { target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] } });
    expect(await screen.findByText('notes.txt is not a JPG, PNG or WebP photo.')).toBeTruthy();
    expect(calls.some((c) => c.url === '/v1/admin/media')).toBe(false);
  });

  it('creates a product with its sizes', async () => {
    const { router } = renderRoutes(routes, '/admin/products/new', { signedIn: true });
    await screen.findByRole('option', { name: 'Adidas' });
    fireEvent.change(screen.getByLabelText('Name (English)'), { target: { value: 'Copa Pure' } });
    fireEvent.change(screen.getByLabelText('Web address'), { target: { value: 'copa-pure' } });
    fireEvent.change(screen.getByLabelText('Brand'), { target: { value: 'adidas' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'boots' } });
    fireEvent.change(screen.getByLabelText('Colour'), { target: { value: 'White' } });
    fireEvent.change(screen.getByLabelText('Sizes (comma separated)'), { target: { value: 'EU 40, EU 41' } });
    fireEvent.change(screen.getByLabelText('Price (USD)'), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create product' }));
    await waitFor(() =>
      expect(calls[0]).toEqual({
        method: 'POST',
        url: '/v1/admin/products',
        body: {
          slug: 'copa-pure',
          brandSlug: 'adidas',
          categorySlug: 'boots',
          name: { en: 'Copa Pure' },
          status: 'draft',
          colors: [{ name: 'White' }],
          variants: [
            { color: 'White', size: 'EU 40', priceCents: 11990 },
            { color: 'White', size: 'EU 41', priceCents: 11990 },
          ],
        },
      }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/products/new-id'));
  });

  it('previews a price import before applying it', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    const file = new File(['sku,price_usd\nPRED-EU39,240.00'], 'prices.csv', { type: 'text/csv' });
    fireEvent.change(await screen.findByLabelText('Update prices from a CSV file'), { target: { files: [file] } });
    const preview = await screen.findByRole('region', { name: 'Import preview' }, { timeout: 5000 });
    expect(within(preview).getByText('PRED-EU39')).toBeTruthy();
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/v1/admin/products/import?apply=false', body: 'sku,price_usd\nPRED-EU39,240.00' });
    fireEvent.click(within(preview).getByRole('button', { name: 'Apply 1 change' }));
    await waitFor(() => expect(calls[1]).toMatchObject({ url: '/v1/admin/products/import?apply=true' }));
    expect(await screen.findByText('Prices updated')).toBeTruthy();
  });

  it('checks a new-product spreadsheet and creates nothing while a row is wrong', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    const csv = 'name,brand,category,colour,sizes,price\nCopa,Fake,boots,White,EU 40,120';
    fireEvent.change(await screen.findByLabelText('New products spreadsheet'), { target: { files: [new File([csv], 'new.csv', { type: 'text/csv' })] } });
    const check = await screen.findByRole('region', { name: 'New products check' });
    expect(await within(check).findByText('Line 2: unknown brand "Fake"')).toBeTruthy();
    expect(within(check).getByRole('button', { name: /Import/ })).toBeDisabled();
  });

  it('creates every product in a good spreadsheet as a draft', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    const csv = 'name,brand,category,colour,sizes,price\nCopa Pure,adidas,boots,White,EU 40|EU 41,120\nCopa Lite,Adidas,Boots,Black,EU 42,90';
    fireEvent.change(await screen.findByLabelText('New products spreadsheet'), { target: { files: [new File([csv], 'new.csv', { type: 'text/csv' })] } });
    const check = await screen.findByRole('region', { name: 'New products check' });
    expect(await within(check).findAllByText('New')).toHaveLength(2);
    fireEvent.click(await within(check).findByRole('button', { name: 'Import 2 new products' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST' && c.url === '/v1/admin/products')).toHaveLength(2));
    expect(calls[0]!.body).toMatchObject({ slug: 'copa-pure', brandSlug: 'adidas', status: 'draft', variants: [{ size: 'EU 40', priceCents: 11990 }, { size: 'EU 41', priceCents: 11990 }] });
    expect(await within(check).findByText('2 created')).toBeTruthy();
  });

  it('updates products already in the shop and adds the new ones, labelling each row first', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    const csv = [
      'name,brand,category,colour,sizes,price,compare_at,main_photo,hover_photo,slug,status',
      'Predator Elite FG,adidas,boots,Red,EU 39,11.90,,media/front.webp,media/back.webp,predator,',
      'Copa Lite,Adidas,Boots,Black,EU 42,90,,,,,',
      'Copa Pure FG,Adidas,Boots,Black,EU 42,180,,,,copa,',
    ].join('\n');
    server.use(http.get(`${API}/v1/admin/products/${PID2}`, () => HttpResponse.json({ product: { ...PRODUCT, id: PID2, slug: 'copa', nameI18n: { en: 'Copa Pure FG' }, variants: [{ ...PRODUCT.variants[0], priceCents: 17990, compareAtCents: null }], images: [] } })));
    fireEvent.change(await screen.findByLabelText('New products spreadsheet'), { target: { files: [new File([csv], 'mixed.csv', { type: 'text/csv' })] } });
    const check = await screen.findByRole('region', { name: 'New products check' });
    const predator = await within(check).findByRole('row', { name: /Predator Elite FG/ });
    expect(predator).toHaveTextContent('Update');
    expect(predator).toHaveTextContent('price $255.00 → $11.90');
    expect(predator).toHaveTextContent('main and hover photos');
    expect(within(check).getByRole('row', { name: /Copa Lite/ })).toHaveTextContent('New');
    expect(within(check).getByRole('row', { name: /Copa Pure FG/ })).toHaveTextContent('No change');
    fireEvent.click(within(check).getByRole('button', { name: 'Import 1 new product, 1 update' }));
    expect(await within(check).findByText('1 created, 1 updated')).toBeTruthy();
    expect(calls).toContainEqual({ method: 'PUT', url: `/v1/admin/products/${PID}/prices`, body: { priceCents: 1190, compareAtCents: null } });
    expect(calls).toContainEqual({ method: 'PUT', url: `/v1/admin/products/${PID}/images`, body: { images: [{ path: 'media/front.webp' }, { path: 'media/back.webp' }] } });
    expect(calls.filter((c) => c.method === 'POST' && c.url === '/v1/admin/products').map((c) => (c.body as { slug: string }).slug)).toEqual(['copa-lite']);
    expect(calls.some((c) => c.url.includes(PID2) && c.method !== 'GET')).toBe(false);
  });

  it('downloads photo links in the file, then uses them for the product', async () => {
    server.use(
      http.post(`${API}/v1/admin/media/from-url`, async ({ request }) => {
        const { url } = (await request.clone().json()) as { url: string };
        await rec(request);
        return HttpResponse.json({ path: `media/${url.endsWith('front.webp') ? 'aaaaaaaa' : 'bbbbbbbb'}-1111-4222-8333-444455556666.webp`, url: '' }, { status: 201 });
      }),
    );
    renderRoutes(routes, '/admin/products', { signedIn: true });
    const csv = ['name,brand,category,colour,sizes,price,compare_at,main_photo,hover_photo,slug', 'Predator Elite FG,adidas,boots,Red,EU 39,255,280,https://cdn.example.com/front.webp,https://cdn.example.com/back.webp,predator'].join('\n');
    fireEvent.change(await screen.findByLabelText('New products spreadsheet'), { target: { files: [new File([csv], 'links.csv', { type: 'text/csv' })] } });
    const check = await screen.findByRole('region', { name: 'New products check' });
    expect(await within(check).findByRole('row', { name: /Predator Elite FG/ })).toHaveTextContent('main and hover photos (downloaded from the links)');
    fireEvent.click(within(check).getByRole('button', { name: 'Import 1 update' }));
    expect(await within(check).findByText('1 updated')).toBeTruthy();
    expect(calls.filter((c) => c.url === '/v1/admin/media/from-url').map((c) => c.body)).toEqual([{ url: 'https://cdn.example.com/front.webp' }, { url: 'https://cdn.example.com/back.webp' }]);
    expect(calls).toContainEqual({
      method: 'PUT',
      url: `/v1/admin/products/${PID}/images`,
      body: { images: [{ path: 'media/aaaaaaaa-1111-4222-8333-444455556666.webp' }, { path: 'media/bbbbbbbb-1111-4222-8333-444455556666.webp' }] },
    });
  });

  it('clears the selection when the list changes, so hidden products are never changed', async () => {
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Predator Elite FG' }));
    expect(screen.getByRole('region', { name: '1 selected' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Draft' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: /selected/ })).toBeNull());
  });

  it('keeps unsaved details when photos are saved', async () => {
    let version = 0;
    server.use(
      http.get(`${API}/v1/admin/products/:id`, () => HttpResponse.json({ product: { ...PRODUCT, updatedAt: `2026-11-26T08:00:0${version}Z` } })),
      http.put(`${API}/v1/admin/products/:id/images`, async ({ request }) => {
        await rec(request);
        version += 1;
        return HttpResponse.json({ product: PRODUCT });
      }),
    );
    renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const name = await screen.findByLabelText('Name (English)');
    fireEvent.change(name, { target: { value: 'Predator, not saved yet' } });
    const photos = screen.getByRole('region', { name: 'Photos' });
    fireEvent.change(within(photos).getByLabelText('Add photos'), { target: { files: [new File(['x'], 'b.png', { type: 'image/png' })] } });
    await waitFor(() => expect(within(photos).getByRole('button', { name: 'Save photos' })).toBeEnabled());
    fireEvent.click(within(photos).getByRole('button', { name: 'Save photos' }));
    await waitFor(() => expect(version).toBe(1));
    await waitFor(() => expect(screen.getByText('Photos saved')).toBeTruthy());
    expect(screen.getByLabelText('Name (English)')).toHaveValue('Predator, not saved yet');
  });

  it('downloads the price list', async () => {
    const create = vi.fn(() => 'blob:prices');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    renderRoutes(routes, '/admin/products', { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Export prices (CSV)' }));
    await waitFor(() => expect(create).toHaveBeenCalled());
  });

  it('exports only what the list is filtered to, as prices or as whole products', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    renderRoutes(routes, '/admin/products?category=boots&status=active&q=copa', { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Export products (CSV)' }));
    await waitFor(() => expect(calls.find((c) => c.url.startsWith('/v1/admin/products/export.csv'))).toBeTruthy());
    const products = new URL(`http://x${calls.find((c) => c.url.startsWith('/v1/admin/products/export.csv'))!.url}`).searchParams;
    expect(Object.fromEntries(products)).toEqual({ q: 'copa', status: 'active', category: 'boots', format: 'products' });
    calls = [];
    fireEvent.click(screen.getByRole('button', { name: 'Export prices (CSV)' }));
    await waitFor(() => expect(calls.find((c) => c.url.startsWith('/v1/admin/products/export.csv'))).toBeTruthy());
    const prices = new URL(`http://x${calls[0]!.url}`).searchParams;
    expect(prices.get('format')).toBe('prices');
    expect(prices.get('category')).toBe('boots');
  });

  it('sets one price for every size, and each size can still be saved on its own', async () => {
    const { queryClient, router } = renderRoutes(routes, `/admin/products/${PID}`, { signedIn: true });
    const sizes = await screen.findByRole('region', { name: 'Sizes and prices' });
    const key = ['me', 'wishlist', MEMBER.id, 'en'];
    queryClient.setQueryData(key, { products: [product(5, { priceCents: 25500 })] });
    fireEvent.change(within(sizes).getByLabelText('Price for all sizes'), { target: { value: '15' } });
    fireEvent.change(within(sizes).getByLabelText('Was, for all sizes (optional)'), { target: { value: '20.00' } });
    fireEvent.click(within(sizes).getByRole('button', { name: 'Apply to all sizes' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PUT', url: `/v1/admin/products/${PID}/prices`, body: { priceCents: 1490, compareAtCents: 2000 } }));
    expect(await screen.findByText('Price set for all 1 size')).toBeTruthy();
    expect(within(sizes).getByRole('button', { name: 'Save EU 39' })).toBeTruthy();

    server.use(http.get(`${API}/v1/me/wishlist`, () => HttpResponse.json({ products: [product(5, { priceCents: 1490 })] })));
    await act(async () => { await router.navigate('/account/wishlist'); });
    await waitFor(() => expect(queryClient.getQueryData(key)).toMatchObject({ products: [{ priceCents: 1490 }] }));
  });
});
