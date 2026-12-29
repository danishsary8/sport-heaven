import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';
import { type SalesReport } from './ReportsPage';
import { presetRange } from './ReportsPage.helpers';

setupMsw();

const REPORT: SalesReport = {
  from: '2026-11-01',
  to: '2026-11-30',
  refundActivity: { approvedReturns: 1, approvedCents: 3000, pendingCents: 1200, recordedCents: 4300, creditCents: 750, unmatchedReturns: 1 },
  totals: { orders: 4, revenueCents: 24000, merchandiseCents: 23000, discountCents: 500, shippingCents: 1500, units: 6, customers: 3, averageOrderCents: 6000, refunds: 1, refundedCents: 3000 },
  days: [
    { date: '2026-11-29', orders: 1, revenueCents: 6000 },
    { date: '2026-11-30', orders: 3, revenueCents: 18000 },
  ],
  byBranch: [{ id: 'bkk1', name: 'BKK1', units: 6, revenueCents: 23000 }],
  byPaymentMethod: [{ method: 'aba_khqr', orders: 4, revenueCents: 24000 }],
  byCategory: [{ slug: 'boots', name: 'Boots', units: 2, revenueCents: 18000 }],
  byBrand: [{ slug: 'nike', name: 'Nike', units: 2, revenueCents: 18000 }],
  topProducts: [{ productId: 'p1', slug: 'mercurial', name: 'Mercurial', units: 2, revenueCents: 18000 }],
};

let queries: URLSearchParams[] = [];
beforeEach(() => {
  queries = [];
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('admin'),
    http.get(`${API}/v1/admin/reports/sales`, ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json(REPORT);
    }),
  );
});

describe('presetRange', () => {
  it('turns presets into Phnom Penh date ranges', () => {
    const now = new Date('2026-03-10T20:00:00Z'); // 11 March in Phnom Penh
    expect(presetRange('today', now)).toEqual({ from: '2026-03-11', to: '2026-03-11' });
    expect(presetRange('7d', now)).toEqual({ from: '2026-03-05', to: '2026-03-11' });
    expect(presetRange('month', now)).toEqual({ from: '2026-03-01', to: '2026-03-11' });
    expect(presetRange('lastMonth', now)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(presetRange('lastMonth', new Date('2026-01-15T00:00:00Z'))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(presetRange('year', now)).toEqual({ from: '2026-01-01', to: '2026-03-11' });
  });
});

describe('admin sales reports', () => {
  it('shows totals, breakdowns and best sellers, and refetches on a new range', async () => {
    renderRoutes(routes, '/admin/reports', { signedIn: true });
    expect((await screen.findAllByText('$240.00')).length).toBeGreaterThan(0);
    const refunds = within(screen.getByRole('region', { name: 'Refund activity' }));
    for (const amount of ['$30.00', '$12.00', '$43.00', '$7.50']) expect(refunds.getByText(amount)).toBeVisible();
    expect(refunds.getByText(/1 return needs review/)).toBeVisible();
    const store = screen.getByRole('listitem', { name: 'By store: BKK1' });
    expect(within(store).getByText(/100% · 6 items/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Mercurial' }).getAttribute('href')).toBe('/admin/products/p1');
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    await waitFor(() => expect(queries.at(-1)?.get('from')).toBe(queries.at(-1)?.get('to')));
  });
});

it('shows only approval totals when the older API omits the breakdown', async () => {
  server.use(http.get(`${API}/v1/admin/reports/sales`, () => HttpResponse.json({ ...REPORT, refundActivity: undefined })));
  renderRoutes(routes, '/admin/reports', { signedIn: true });
  expect(await screen.findByText('Approved returns')).toBeVisible();
  expect(screen.getByText('The refund breakdown is unavailable.')).toBeVisible();
  expect(screen.queryByText('Refunds recorded')).toBeNull();
});

it('separates retained buyers from repeat orders and resets costs when dates change', async () => {
  server.use(http.get(`${API}/v1/admin/reports/sales`, () => HttpResponse.json({
    ...REPORT,
    purchasing: { previousCustomers: 4, retainedCustomers: 2, repeatCustomers: 1, repeatRevenueCents: 9010 },
    previousPeriod: { orders: 2, revenueCents: 12000, averageOrderCents: 6000 },
    adjustments: { creditSpentCents: 500, approvedReturnsCents: 4500 },
  })));
  renderRoutes(routes, '/admin/reports', { signedIn: true });
  const buyers = within(await screen.findByRole('region', { name: 'Customer retention' }));
  expect(buyers.getByText('50.0%')).toBeVisible();
  expect(buyers.getByText('$90.10')).toBeVisible();
  expect(screen.getByText('Net sales $200.00')).toBeVisible();
  const enter = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  enter('Cost of goods sold', '199.99');
  enter('Delivery expenses', '0');
  enter('Other expenses', '2.011');
  expect(screen.getByText(/Enter all three/)).toBeVisible();
  enter('Other expenses', '2.01');
  expect(screen.getByText('Takings · +100.0% · Previously $120.00')).toBeVisible();
  expect(screen.getByText('Gross profit $0.01')).toBeVisible();
  expect(screen.getByText('Profit per paid order -$0.50')).toBeVisible();
  expect(screen.getByText('Estimated profit -$2.00 · Margin -1.0%')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Today' }));
  expect(await screen.findByLabelText('Other expenses')).toHaveValue('');
});

it('blocks 367 inclusive days before fetching or exporting and accepts a leap year', async () => {
  renderRoutes(routes, '/admin/reports', { signedIn: true });
  await screen.findByRole('region', { name: 'Refund activity' });
  fireEvent.click(screen.getByRole('button', { name: 'Custom' }));
  const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  set('From', '2024-01-01');
  set('To', '2025-01-01');
  expect(screen.getByText(/at most 366 days/)).toBeVisible();
  for (const name of ['Orders CSV', 'Products CSV']) expect(screen.getByRole('button', { name })).toBeDisabled();
  set('To', '2024-12-31');
  await waitFor(() => expect(queries.at(-1)?.get('to')).toBe('2024-12-31'));
  expect(queries.some((q) => q.get('from') === '2024-01-01' && q.get('to') === '2025-01-01')).toBe(false);
  expect(screen.getByRole('button', { name: 'Orders CSV' })).toBeEnabled();
  set('To', '2024-01-01');
  expect(screen.getByRole('button', { name: 'Products CSV' })).toBeEnabled();
});

it('links finance exceptions to the affected orders without guessing refund amounts', async () => {
  server.use(http.get(`${API}/v1/admin/reports/sales`, () => HttpResponse.json({
    ...REPORT, refundActivity: { ...REPORT.refundActivity, exceptions: [
      { orderNumber: 'ORD-1', kind: 'duplicate_payment', attempt: 2, paymentCents: 2499 },
      { orderNumber: 'ORD-2', kind: 'unknown_refund', attempt: null, paymentCents: null },
      { orderNumber: 'ORD-3', kind: 'unmatched_return', returnNumber: 'RMA-1' },
    ] },
  })));
  renderRoutes(routes, '/admin/reports', { signedIn: true });
  fireEvent.click(await screen.findByText('Finance exceptions (3)'));
  expect(screen.getByRole('link', { name: 'ORD-1' })).toHaveAttribute('href', '/admin/orders/ORD-1');
  expect(screen.getByText(/Duplicate payment.*attempt 2.*\$24.99/)).toBeVisible();
  expect(screen.getByText(/Refund amount unknown/)).toBeVisible();
  expect(screen.getByText(/Unmatched return.*RMA-1/)).toBeVisible();
  expect(screen.getByText('$12.00')).toBeVisible();
});
