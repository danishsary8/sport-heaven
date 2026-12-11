import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';
import { categoryTree, type AdminCategory } from './TaxonomyPage.helpers';

setupMsw();

const BRANDS = [
  { id: 'b1', slug: 'nike', name: 'Nike', logoPath: null, logoUrl: null, products: 12 },
  { id: 'b2', slug: 'puma', name: 'Puma', logoPath: null, logoUrl: null, products: 0 },
];
const cat = (id: string, slug: string, en: string, parentSlug: string | null, products = 0, children = 0): AdminCategory => ({ id, slug, name: { en }, parentSlug, products, children });
const CATS = [cat('c1', 'boots', 'Boots', null, 5, 1), cat('c2', 'jerseys', 'Jerseys', null, 3), cat('c3', 'fg-boots', 'FG boots', 'boots')];

let calls: { method: string; url: string; body: unknown }[] = [];
const rec = (status = 200) => async ({ request }: { request: Request }) => {
  const text = await request.text();
  calls.push({ method: request.method, url: request.url.replace(API, ''), body: text ? JSON.parse(text) : null });
  return status === 204 ? new HttpResponse(null, { status }) : HttpResponse.json({}, { status });
};

beforeEach(() => {
  calls = [];
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('admin'),
    http.get(`${API}/v1/admin/taxonomy`, () => HttpResponse.json({ brands: BRANDS, categories: CATS })),
    http.patch(`${API}/v1/admin/brands/:id`, rec()),
    http.post(`${API}/v1/admin/brands`, rec(201)),
    http.delete(`${API}/v1/admin/brands/:id`, rec(204)),
    http.put(`${API}/v1/admin/brands/order`, rec()),
    http.put(`${API}/v1/admin/categories/order`, rec()),
    http.patch(`${API}/v1/admin/categories/:id`, rec()),
  );
});

describe('categoryTree', () => {
  it('puts children under their parent', () => {
    expect(categoryTree(CATS).map(([c, d]) => `${d}:${c.slug}`)).toEqual(['0:boots', '1:fg-boots', '0:jerseys']);
  });
});

describe('admin brands and categories', () => {
  it('reorders, edits and deletes brands; a brand with products cannot be deleted', async () => {
    renderRoutes(routes, '/admin/brands-categories', { signedIn: true });
    const nike = await screen.findByRole('listitem', { name: 'Nike' });
    expect((within(nike).getByRole('button', { name: 'Delete Nike' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(nike).getByRole('button', { name: 'Move Nike down' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PUT', url: '/v1/admin/brands/order', body: { ids: ['b2', 'b1'] } }));

    fireEvent.click(within(nike).getByRole('button', { name: 'Edit Nike' }));
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Nike Football' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PATCH', url: '/v1/admin/brands/b1', body: { name: 'Nike Football' } }));

    window.confirm = () => true;
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Puma' })).getByRole('button', { name: 'Delete Puma' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'DELETE', url: '/v1/admin/brands/b2', body: null }));
  });

  it('moves a category within its group and changes its parent', async () => {
    renderRoutes(routes, '/admin/brands-categories', { signedIn: true });
    fireEvent.click(await screen.findByRole('tab', { name: 'categories' }));
    const jerseys = await screen.findByRole('listitem', { name: 'Jerseys' });
    fireEvent.click(within(jerseys).getByRole('button', { name: 'Move Jerseys up' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PUT', url: '/v1/admin/categories/order', body: { ids: ['c2', 'c1', 'c3'] } }));

    fireEvent.click(within(screen.getByRole('listitem', { name: 'Boots' })).getByRole('button', { name: 'Edit Boots' }));
    const parent = await screen.findByLabelText('Sits inside');
    expect(within(parent).queryByRole('option', { name: 'FG boots' })).toBeNull();
    fireEvent.change(parent, { target: { value: 'jerseys' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PATCH', url: '/v1/admin/categories/c1', body: { parentSlug: 'jerseys' } }));
  });
});
