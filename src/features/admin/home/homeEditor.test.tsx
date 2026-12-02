import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';

setupMsw();

const S1 = { id: 's1', type: 'hero', payload: { title: { en: 'Matchday gear' }, link: { collection: 'new-arrivals' } }, sort: 1, active: true, startsAt: null, endsAt: null };
const S2 = { id: 's2', type: 'product_rail', payload: { title: { en: 'Best sellers' }, query: { sort: 'best_selling' } }, sort: 2, active: false, startsAt: null, endsAt: null };
const HOME = {
  sections: [S1, S2],
  options: { categories: [{ slug: 'boots', name: 'Boots' }, { slug: 'jerseys', name: 'Jerseys' }], brands: [{ slug: 'nike', name: 'Nike' }], collections: [{ slug: 'new-arrivals', name: 'New arrivals', active: true }] },
};

let calls: { method: string; url: string; body: unknown }[] = [];
const rec = (status = 200) => async ({ request }: { request: Request }) => {
  calls.push({ method: request.method, url: request.url.replace(API, ''), body: await request.json() });
  return HttpResponse.json({}, { status });
};

beforeEach(() => {
  calls = [];
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('admin'),
    http.get(`${API}/v1/admin/home`, () => HttpResponse.json(HOME)),
    http.get(`${API}/v1/admin/collections`, () => HttpResponse.json({ collections: [] })),
    http.post(`${API}/v1/admin/home/sections`, rec(201)),
    http.patch(`${API}/v1/admin/home/sections/:id`, rec()),
    http.put(`${API}/v1/admin/home/order`, rec()),
    http.post(`${API}/v1/admin/collections`, rec(201)),
  );
});

describe('admin home page editor', () => {
  it('lists sections with their state, reorders and shows a hidden one', async () => {
    renderRoutes(routes, '/admin/home', { signedIn: true });
    const hero = await screen.findByRole('listitem', { name: /Hero banner: Matchday gear/ });
    expect(within(hero).getByText('Live')).toBeTruthy();
    const rail = screen.getByRole('listitem', { name: /Product row: Best sellers/ });
    expect(within(rail).getByText('Off')).toBeTruthy();
    fireEvent.click(within(rail).getByRole('button', { name: 'Move Best sellers up' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PUT', url: '/v1/admin/home/order', body: { ids: ['s2', 's1'] } }));
    fireEvent.click(within(rail).getByRole('button', { name: 'Show Best sellers' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PATCH', url: '/v1/admin/home/sections/s2', body: { active: true } }));
  });

  it('adds a category tiles section', async () => {
    renderRoutes(routes, '/admin/home', { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: /Add section/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Category tiles/ }));
    fireEvent.change(await screen.findByLabelText('Title (English)'), { target: { value: 'Shop boots' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to home page' }));
    expect(await screen.findByText('Pick at least one category.')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Boots'));
    fireEvent.click(screen.getByRole('button', { name: 'Add to home page' }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'POST',
        url: '/v1/admin/home/sections',
        body: { type: 'category_grid', payload: { title: { en: 'Shop boots' }, categories: ['boots'] }, startsAt: null, endsAt: null },
      }),
    );
  });

  it('creates a collection from a name and a rule', async () => {
    renderRoutes(routes, '/admin/home', { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: /New collection/ }));
    fireEvent.change(await screen.findByLabelText('Name (English)'), { target: { value: 'Nike Boots' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'boots' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create collection' }));
    await waitFor(() =>
      expect(calls).toContainEqual({ method: 'POST', url: '/v1/admin/collections', body: { slug: 'nike-boots', name: { en: 'Nike Boots' }, description: null, rule: { category: 'boots' } } }),
    );
  });
});
