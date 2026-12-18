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

it('totals the selected priority without fetching again', async () => {
  let requests = 0;
  server.use(http.get(`${API}/v1/admin/stock/reorder`, () => {
    requests++;
    return HttpResponse.json({
      items: [ITEM, { ...ITEM, variantId: 'v2', size: 'EU 43', available: 2, daysLeft: 7, suggested: 5 }],
      threshold: 2, days: 30, cover: 30, branch: 'bkk1',
    });
  }));
  renderRoutes(routes, '/admin/reorder', { signedIn: true });
  expect(await screen.findByText(/16 units suggested/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Up to 7 days left (1)' }));
  expect(screen.getByText(/5 units suggested/)).toBeVisible();
  expect(screen.queryByRole('row', { name: 'Mercurial EU 42' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'No recent sales (0)' }));
  expect(screen.getByText('No sizes match this priority.')).toBeVisible();
  expect(requests).toBe(1);
});

it('uses totals across pages and resets paging when the priority or cover changes', async () => {
  server.use(http.get(`${API}/v1/admin/stock/reorder`, ({ request }) => {
    const params = new URL(request.url).searchParams;
    queries.push(params);
    const idle = params.get('priority') === 'idle';
    const page = Number(params.get('page'));
    return HttpResponse.json({
      items: [{ ...ITEM, name: `Page ${page} product`, sold: idle ? 0 : 9 }],
      threshold: 2, days: 30, cover: 30, branch: 'bkk1', pageSize: 50,
      counts: { all: 1200, out: 101, idle: 60, soon: 10 },
      total: idle ? 60 : 1200, suggestedUnits: idle ? 180 : 3600,
    });
  }));
  renderRoutes(routes, '/admin/reorder', { signedIn: true });
  expect(await screen.findByText('Page 1 of 24')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('Page 2 product')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'No recent sales (60)' }));
  expect(await screen.findByText('180 units suggested across 60 matching sizes')).toBeVisible();
  expect(screen.getByText('Page 1 of 2')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Order enough for'), { target: { value: '60' } });
  expect(await screen.findByText('Page 1 of 24')).toBeVisible();
  expect(queries.at(-1)?.get('priority')).toBe('all');
});

it('does not offer unavailable pages when the previous API returns a single list', async () => {
  const items = Array.from({ length: 51 }, (_, index) => ({ ...ITEM, variantId: String(index), size: String(index) }));
  server.use(http.get(`${API}/v1/admin/stock/reorder`, () => HttpResponse.json({
    items, threshold: 2, days: 30, cover: 30, branch: 'bkk1',
  })));
  renderRoutes(routes, '/admin/reorder', { signedIn: true });
  expect(await screen.findByText('561 units suggested across 51 matching sizes')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
});

it('projects demand for a size above the low line and keeps the forecast horizon', async () => {
  server.use(http.get(`${API}/v1/admin/stock/reorder`, ({ request }) => {
    const params = new URL(request.url).searchParams;
    queries.push(params);
    const forecast = params.get('mode') === 'forecast';
    return HttpResponse.json({
      lead: Number(params.get('lead')), mode: forecast ? 'forecast' : 'low', threshold: 2, days: 30, cover: Number(params.get('cover')), branch: 'bkk1',
      items: forecast ? [{ ...ITEM, available: 12, daysLeft: 40, demand: 18, suggested: 8 }] : [],
    });
  }));
  renderRoutes(routes, '/admin/reorder', { signedIn: true });
  await screen.findByText('Nothing to reorder');
  fireEvent.change(screen.getByLabelText('Order enough for'), { target: { value: '60' } });
  fireEvent.change(screen.getByLabelText('Planning view'), { target: { value: 'forecast' } });
  expect(await screen.findByText('Demand (60d)')).toBeVisible();
  expect(screen.getByText('40 days left')).toBeVisible();
  expect(screen.getByText('18')).toBeVisible();
  expect(queries.at(-1)?.get('mode')).toBe('forecast');
  fireEvent.change(screen.getByLabelText('Supplier lead time'), { target: { value: '14' } });
  expect(await screen.findByText('Demand (74d)')).toBeVisible();
  expect(queries.at(-1)?.get('lead')).toBe('14');
});
