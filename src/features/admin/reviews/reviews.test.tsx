import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';
import type { AdminReview } from './ReviewsAdminPage';

setupMsw();

const R: AdminReview = { id: 'r1', productSlug: 'f50', productName: 'F50 Elite', customerId: 'u1', customer: 'Sok Dara', rating: 2, title: 'Too narrow', body: 'Runs narrow for wide feet.', size: 'EU 42', status: 'pending', reply: null, createdAt: '2026-11-30T00:00:00Z', updatedAt: '2026-11-30T00:00:00Z' };
let calls: { url: string; body: unknown }[] = [];
beforeEach(() => {
  calls = [];
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('staff'),
    http.get(`${API}/v1/admin/reviews`, () => HttpResponse.json({ reviews: [R], total: 1, pending: 1 })),
    http.patch(`${API}/v1/admin/reviews/:id`, async ({ request }) => {
      calls.push({ url: new URL(request.url).pathname, body: await request.json() });
      return HttpResponse.json({ review: { id: 'r1', status: 'published', reply: null } });
    }),
  );
});

describe('admin reviews', () => {
  it('publishes and replies to a waiting review; staff cannot delete', async () => {
    renderRoutes(routes, '/admin/reviews', { signedIn: true });
    const row = await screen.findByRole('listitem', { name: 'Review of F50 Elite by Sok Dara' });
    expect(within(row).getByText('Waiting')).toBeTruthy();
    expect(within(row).queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: 'Publish review by Sok Dara' }));
    await waitFor(() => expect(calls).toContainEqual({ url: '/v1/admin/reviews/r1', body: { status: 'published' } }));
    fireEvent.click(within(row).getByRole('button', { name: 'Reply' }));
    fireEvent.change(within(row).getByLabelText('Public reply'), { target: { value: 'Try a half size up.' } });
    fireEvent.click(within(row).getByRole('button', { name: 'Save reply' }));
    await waitFor(() => expect(calls).toContainEqual({ url: '/v1/admin/reviews/r1', body: { reply: 'Try a half size up.' } }));
    // Saved: the editor closes.
    await waitFor(() => expect(within(row).queryByLabelText('Public reply')).toBeNull());
  });

  it('goes back a page when the last waiting reviews on a later page are handled', async () => {
    const pages: string[] = [];
    // 30 waiting reviews: page 2 holds the last 5. Once they are published, page 2 comes back empty.
    let handled = false;
    server.use(
      http.get(`${API}/v1/admin/reviews`, ({ request }) => {
        const page = new URL(request.url).searchParams.get('page') ?? '1';
        pages.push(page);
        if (page === '2') return HttpResponse.json(handled ? { reviews: [], total: 25, pending: 25 } : { reviews: [R], total: 30, pending: 30 });
        return HttpResponse.json({ reviews: [{ ...R, id: 'r0', customer: 'Chan Vanna' }], total: handled ? 25 : 30, pending: handled ? 25 : 30 });
      }),
    );
    renderRoutes(routes, '/admin/reviews', { signedIn: true });
    await screen.findByRole('listitem', { name: /Chan Vanna/ });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const row = await screen.findByRole('listitem', { name: /Sok Dara/ });
    handled = true;
    fireEvent.click(within(row).getByRole('button', { name: 'Publish review by Sok Dara' }));
    expect(await screen.findByRole('listitem', { name: /Chan Vanna/ })).toBeTruthy();
    await waitFor(() => expect(pages.at(-1)).toBe('1'));
    expect(screen.queryByText('All caught up')).toBeNull();
  });
});
