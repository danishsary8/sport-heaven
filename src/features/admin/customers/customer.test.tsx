import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';
import { customerBadges, type CustomerProfile } from './CustomerPage.helpers';

setupMsw();

const PROFILE: CustomerProfile = {
  user: { id: 'u1', phone: '+85512345678', email: null, fullName: 'Sok Dara', role: 'customer', staffBranchId: null, phoneVerified: true, createdAt: '2026-01-05T00:00:00Z', preferredBootSize: '42', preferredJerseySize: 'M' } as CustomerProfile['user'],
  stats: { orders: 3, paidOrders: 2, spendCents: 8980, refundedCents: 0, averageCents: 4490, firstOrderAt: '2026-02-01T00:00:00Z', lastOrderAt: '2026-11-20T00:00:00Z', wishlist: 4 },
  loyalty: { points: 120, lifetimeSpendCents: 8980, tier: 'silver' },
  ledger: [{ id: 1, delta: 45, reason: 'order_paid', note: null, orderNumber: 'SH-1001', createdAt: '2026-11-20T00:00:00Z' }],
  orders: [{ number: 'SH-1001', status: 'completed', paymentStatus: 'paid', paymentMethod: 'aba_khqr', fulfillment: 'delivery', totalCents: 4490, items: 1, guest: true, createdAt: '2026-11-20T00:00:00Z' }],
  returns: [],
  addresses: [{ id: 'a1', label: 'Home', recipientName: 'Sok Dara', phone: '+85512345678', street: 'St 63', landmark: null, province: 'Phnom Penh', isDefault: true }],
  notes: [{ id: 'n1', body: 'Prefers Telegram', pinned: false, authorId: 'someone-else', author: 'Vanna', createdAt: '2026-11-21T00:00:00Z' }],
};

let calls: { method: string; url: string; body: unknown }[] = [];
const rec = (status = 200) => async ({ request }: { request: Request }) => {
  const text = await request.text();
  calls.push({ method: request.method, url: request.url.replace(API, ''), body: text ? JSON.parse(text) : null });
  return HttpResponse.json({}, { status });
};

beforeEach(() => {
  calls = [];
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('staff'),
    http.get(`${API}/v1/admin/customers/u1`, () => HttpResponse.json(PROFILE)),
    http.post(`${API}/v1/admin/customers/u1/notes`, rec(201)),
    http.patch(`${API}/v1/admin/customers/u1/notes/:id`, rec()),
    http.get(`${API}/v1/admin/customers/u1/credit`, () => HttpResponse.json({ balanceCents: 1500, history: [{ id: 1, deltaCents: 1500, label: 'Return', note: 'Return RMA-1', orderNumber: null, createdAt: '2026-11-21T00:00:00Z' }] })),
    http.post(`${API}/v1/admin/customers/u1/credit`, rec()),
  );
});

describe('customerBadges', () => {
  it('labels new, regular, lapsed and refunded customers', () => {
    const now = Date.parse('2026-12-01T00:00:00Z');
    expect(customerBadges({ stats: { ...PROFILE.stats, paidOrders: 0 }, loyalty: PROFILE.loyalty }, now)).toEqual(['No paid orders yet']);
    expect(customerBadges({ stats: { ...PROFILE.stats, paidOrders: 6, refundedCents: 100 }, loyalty: PROFILE.loyalty }, now)).toEqual(['Regular', 'Has refunds']);
    expect(customerBadges({ stats: { ...PROFILE.stats, paidOrders: 1, lastOrderAt: '2026-01-01T00:00:00Z' }, loyalty: PROFILE.loyalty }, now)).toEqual(['First-time buyer', 'Not seen in 6 months']);
  });
});

describe('admin customer profile', () => {
  it('shows the customer to staff and adds and pins notes', async () => {
    renderRoutes(routes, '/admin/customers/u1', { signedIn: true });
    expect(await screen.findByRole('heading', { name: 'Sok Dara' })).toBeTruthy();
    expect(screen.getByText('$89.80')).toBeTruthy();
    expect(screen.getByText('Guest checkout')).toBeTruthy();
    expect(screen.getByRole('link', { name: /SH-1001/ }).getAttribute('href')).toBe('/admin/orders/SH-1001');

    const note = screen.getByRole('listitem', { name: 'Note: Prefers Telegram' });
    // Staff cannot delete someone else's note.
    expect(within(note).queryByRole('button', { name: 'Delete note' })).toBeNull();
    fireEvent.click(within(note).getByRole('button', { name: 'Pin note' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PATCH', url: '/v1/admin/customers/u1/notes/n1', body: { pinned: true } }));

    fireEvent.change(screen.getByLabelText('New note'), { target: { value: 'Wears EU 42' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', url: '/v1/admin/customers/u1/notes', body: { body: 'Wears EU 42' } }));
  });

  it('shows store credit; only admins can change it, with a reason', async () => {
    server.use(...adminBase('admin'));
    renderRoutes(routes, '/admin/customers/u1', { signedIn: true });
    const card = (await screen.findByRole('heading', { name: 'Store credit' })).closest('section')!;
    expect(await within(card).findByText('$15.00')).toBeTruthy();
    expect(within(card).getByText('+$15.00')).toBeTruthy();
    // The label shows a typographic minus; typing that one (or a pasted en dash) must work like '-'.
    fireEvent.change(within(card).getByLabelText(/Add credit/), { target: { value: '−5' } });
    fireEvent.click(within(card).getByRole('button', { name: 'Save credit' }));
    expect(await within(card).findByText(/Say why/)).toBeTruthy();
    fireEvent.change(within(card).getByLabelText('Reason'), { target: { value: 'Mistake' } });
    fireEvent.click(within(card).getByRole('button', { name: 'Save credit' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', url: '/v1/admin/customers/u1/credit', body: { deltaCents: -500, note: 'Mistake' } }));
  });

  it('staff see the credit but cannot change it', async () => {
    renderRoutes(routes, '/admin/customers/u1', { signedIn: true });
    const card = (await screen.findByRole('heading', { name: 'Store credit' })).closest('section')!;
    expect(await within(card).findByText('$15.00')).toBeTruthy();
    expect(within(card).queryByRole('button', { name: 'Save credit' })).toBeNull();
  });
});

it('separates actual money returned from store credit and shows a zero net balance', async () => {
  server.use(http.get(`${API}/v1/admin/customers/u1`, () => HttpResponse.json({
    ...PROFILE,
    stats: { ...PROFILE.stats, grossPaymentCents: 8980, refundedCents: 8980, netPaymentCents: 0, creditIssuedCents: 550 },
  })));
  renderRoutes(routes, '/admin/customers/u1', { signedIn: true });
  const payments = await screen.findByRole('region', { name: 'Payment summary' });
  expect(payments).toHaveTextContent('Gross payments$89.80');
  expect(payments).toHaveTextContent('Money refunded$89.80');
  expect(payments).toHaveTextContent('Net payments$0.00');
  expect(payments).toHaveTextContent('Credit issued$5.50');
});
