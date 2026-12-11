import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';
import { urgency, type ReorderItem } from './ReorderPage.helpers';

setupMsw();

const ITEM: ReorderItem = { variantId: 'v1', productId: 'p1', name: 'Mercurial', slug: 'mercurial', brand: 'Nike', size: 'EU 42', sku: 'MERC-42', available: 0, sold: 9, perDay: 0.3, daysLeft: 0, suggested: 11 };
let queries: URLSearchParams[] = [];
beforeEach(() => {
  queries = [];
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('staff'),
    http.get(`${API}/v1/admin/stock/reorder`, ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json({ items: [ITEM], threshold: 2, days: 30, cover: 30, branch: 'bkk1' });
    }),
  );
});

describe('urgency', () => {
  it('names how urgent a size is', () => {
    expect(urgency({ available: 0, daysLeft: 0, sold: 3 }).label).toBe('Sold out, selling');
    expect(urgency({ available: 2, daysLeft: 5, sold: 12 })).toEqual({ label: '5 days left', tone: 'bad' });
    expect(urgency({ available: 2, daysLeft: 15, sold: 4 }).tone).toBe('warn');
    expect(urgency({ available: 1, daysLeft: null, sold: 0 }).label).toBe('Low, not selling');
  });
});

describe('reorder page', () => {
  it('lists sizes to reorder for staff and links to restock', async () => {
    renderRoutes(routes, '/admin/reorder', { signedIn: true });
    const row = await screen.findByRole('row', { name: 'Mercurial EU 42' });
    expect(within(row).getByText('11')).toBeTruthy();
    expect(within(row).getByText('Sold out, selling')).toBeTruthy();
    expect(within(row).getByRole('link', { name: 'Restock' }).getAttribute('href')).toBe('/admin/stock?q=MERC-42');
    expect(screen.queryByLabelText('Store')).toBeNull();
    fireEvent.change(screen.getByLabelText('Order enough for'), { target: { value: '60' } });
    await waitFor(() => expect(queries.at(-1)?.get('cover')).toBe('60'));
  });

  it('sends an admin to restock at the store the list is for', async () => {
    server.use(...adminBase('admin'));
    renderRoutes(routes, '/admin/reorder', { signedIn: true });
    await screen.findByRole('row', { name: 'Mercurial EU 42' });
    fireEvent.change(await screen.findByLabelText('Store'), { target: { value: 'sonthormuk' } });
    await waitFor(() => expect(queries.at(-1)?.get('branch')).toBe('sonthormuk'));
    const row = await screen.findByRole('row', { name: 'Mercurial EU 42' });
    expect(within(row).getByRole('link', { name: 'Restock' }).getAttribute('href')).toBe('/admin/stock?q=MERC-42&branch=sonthormuk');
  });
});
