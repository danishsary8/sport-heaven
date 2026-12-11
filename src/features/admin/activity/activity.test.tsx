import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';
import { type ActivityEntry } from './ActivityPage';
import { describeActivity } from './ActivityPage.helpers';

setupMsw();

const E = (over: Partial<ActivityEntry>): ActivityEntry => ({ id: 1, actorId: 'u1', actor: 'Vanna', actorRole: 'admin', method: 'POST', path: '/v1/admin/stock/sale', status: 200, body: null, createdAt: '2026-12-01T03:00:00Z', ...over });

let queries: URLSearchParams[] = [];
beforeEach(() => {
  queries = [];
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('admin'),
    http.get(`${API}/v1/admin/activity`, ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json({
        entries: [E({ id: 2, method: 'POST', path: '/v1/admin/orders/SH-1/status', body: { to: 'completed' } }), E({ id: 1, status: 403, actorRole: 'staff', method: 'PUT', path: '/v1/admin/settings/return_rules' })],
        total: 2,
        page: 1,
        pageSize: 50,
        actors: [{ id: 'u1', name: 'Vanna' }],
        areas: ['orders', 'settings'],
      });
    }),
  );
});

describe('describeActivity', () => {
  it('turns requests into sentences with links', () => {
    expect(describeActivity('POST', '/v1/admin/orders/SH-12/status')).toEqual({ text: 'Changed the status of order SH-12', href: '/admin/orders/SH-12' });
    expect(describeActivity('PUT', '/v1/admin/settings/return_rules').text).toBe('Changed setting “return_rules”');
    expect(describeActivity('PATCH', '/v1/admin/brands/abc').text).toBe('Updated brands');
    expect(describeActivity('DELETE', '/v1/admin/customers/u9/notes/n1')).toEqual({ text: 'Changed a customer note', href: '/admin/customers/u9' });
  });
});

describe('admin activity page', () => {
  it('lists entries, shows refusals and details, and filters', async () => {
    renderRoutes(routes, '/admin/activity', { signedIn: true });
    const order = await screen.findByRole('listitem', { name: 'Changed the status of order SH-1' });
    fireEvent.click(within(order).getByRole('button', { name: 'Details' }));
    expect(within(order).getByText(/"completed"/)).toBeTruthy();
    expect(within(screen.getByRole('listitem', { name: /Changed setting/ })).getByText('Not allowed')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Area'), { target: { value: 'orders' } });
    await waitFor(() => expect(queries.at(-1)?.get('area')).toBe('orders'));
  });
});
