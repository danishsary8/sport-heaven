import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';
import { isNewOrder } from './useAdminBadges';

setupMsw();

beforeEach(() => {
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('admin'),
  );
  // Added after the defaults, so it wins over adminBase's zero counts.
  server.use(
    http.get(`${API}/v1/admin/badges`, () => HttpResponse.json({ orders: 3, returns: 0, questions: 1, reviews: 120, latestOrderAt: '2026-12-01T03:00:00Z' })),
    http.get(`${API}/v1/admin/overview`, () => HttpResponse.json({ error: { code: 'x', message: 'x' } }, { status: 500 })),
  );
});

describe('isNewOrder', () => {
  it('only fires for an order newer than the last one seen, never on the first load', () => {
    expect(isNewOrder(undefined, '2026-12-01T03:00:00Z')).toBe(false);
    expect(isNewOrder('2026-12-01T03:00:00Z', '2026-12-01T03:00:00Z')).toBe(false);
    expect(isNewOrder('2026-12-01T03:00:00Z', '2026-12-01T03:05:00Z')).toBe(true);
    expect(isNewOrder(null, '2026-12-01T03:05:00Z')).toBe(true);
    expect(isNewOrder(null, null)).toBe(false);
  });
});

describe('admin menu badges', () => {
  it('shows waiting counts on the menu and a sound toggle', async () => {
    renderRoutes(routes, '/admin', { signedIn: true });
    const nav = await screen.findByRole('navigation', { name: 'Admin' });
    expect(await within(nav).findByRole('link', { name: 'Orders, 3 waiting' }, { timeout: 4000 })).toBeTruthy();
    expect(within(nav).getByRole('link', { name: 'Reviews, 120 waiting' })).toBeTruthy();
    expect(within(nav).getByRole('link', { name: 'Returns' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /new-order sound|sound for new orders/ })).toBeTruthy();
  });
});
