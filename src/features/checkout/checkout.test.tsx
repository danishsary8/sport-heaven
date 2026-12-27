import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../app/routes';
import { configureApi } from '../../lib/api';
import { ADDRESS, BRANCHES, GEO, MENU, cart, cartLine, order, sessionFor } from '../../test/fixtures';
import { API, server, setupMsw } from '../../test/msw';
import { renderRoutes } from '../../test/render';

setupMsw();

let quotes: Record<string, unknown>[] = [];
let orders: { body: Record<string, unknown>; key: string | null }[] = [];

const QUOTE_EXTRA = {
  quoteVersion: 'a'.repeat(64),
  khrRate: 4100,
  shippingOptions: [
    { methodId: 'pp_rider', name: 'Phnom Penh rider', available: true, feeCents: 250, eta: 'Same or next day' },
    { methodId: 'province_courier', name: 'Province courier', available: false, feeCents: null, eta: null },
  ],
  pickupBranches: [
    { id: 'sensok', name: 'Sen Sok Pitch Hub' },
    { id: 'sonthormuk', name: 'Sonthormuk Flagship' },
  ],
  paymentMethods: ['aba_khqr', 'card', 'cash_on_pickup'],
};

beforeEach(() => {
  quotes = [];
  orders = [];
  sessionStorage.clear();
  configureApi({ baseUrl: API });
  server.use(
    http.get(`${API}/v1/catalog/menu`, () => HttpResponse.json(MENU)),
    http.get(`${API}/v1/branches`, () => HttpResponse.json(BRANCHES)),
    http.get(`${API}/v1/cart`, () => HttpResponse.json(cart([cartLine(1)]))),
    http.get(`${API}/v1/geo/provinces`, () => HttpResponse.json(GEO.provinces)),
    http.get(`${API}/v1/geo/districts`, () => HttpResponse.json(GEO.districts)),
    http.get(`${API}/v1/geo/communes`, () => HttpResponse.json(GEO.communes)),
    http.post(`${API}/v1/checkout/quote`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      quotes.push(body);
      const shipping = body.shippingMethodId === 'pp_rider' ? 250 : 0;
      const base = cart([cartLine(1)]);
      return HttpResponse.json({ cart: { ...base.cart, pricing: { ...base.cart.pricing, shippingCents: shipping, totalCents: 9500 + shipping, totalKhr: (9500 + shipping) * 41 } }, ...QUOTE_EXTRA });
    }),
    http.post(`${API}/v1/orders`, async ({ request }) => {
      orders.push({ body: (await request.json()) as Record<string, unknown>, key: request.headers.get('idempotency-key') });
      return HttpResponse.json({ order: order(), payment: null, paymentError: null, orderAccessToken: 'tok-123' }, { status: 201 });
    }),
  );
});

async function fillGuestDelivery() {
  fireEvent.change(await screen.findByLabelText('Full name'), { target: { value: 'Dara Sok' } });
  fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '012 345 678' } });
  await screen.findByRole('option', { name: 'Phnom Penh' });
  fireEvent.change(screen.getByLabelText('Province or city'), { target: { value: '12' } });
  await screen.findByRole('option', { name: 'Chamkar Mon' });
  fireEvent.change(screen.getByLabelText('District'), { target: { value: '1201' } });
  await screen.findByRole('option', { name: 'Tonle Bassac' });
  fireEvent.change(screen.getByLabelText('Commune'), { target: { value: '120101' } });
  fireEvent.change(screen.getByLabelText('Street, house and floor'), { target: { value: 'St 51, house 12' } });
  fireEvent.click(await screen.findByRole('radio', { name: /Phnom Penh rider/ }));
  fireEvent.click(screen.getByRole('radio', { name: /^KHQR/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the terms/ }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Place order' })).toBeEnabled());
}

describe('checkout', () => {
  it('shows the printed name and number in the summary, and the delivery price before a method is chosen', async () => {
    const printed = cart([cartLine(1, { customPrint: { name: 'DARA', number: 10, patch: 'none', font: 'pro-condensed' }, printFeeCents: 400, lineTotalCents: 9900 })]);
    server.use(
      http.get(`${API}/v1/cart`, () => HttpResponse.json(printed)),
      http.post(`${API}/v1/checkout/quote`, () => HttpResponse.json({ ...printed, ...QUOTE_EXTRA })),
    );
    renderRoutes(routes, '/checkout');
    const summary = await screen.findByRole('complementary', { name: 'Order summary' });
    expect(await within(summary).findByText('Printed DARA, number 10 (+$4.00)')).toBeTruthy();
    expect(within(summary).getByText('Printing').closest('div')!).toHaveTextContent('$4.00');
    expect(within(summary).getByText('Delivery').closest('div')!).toHaveTextContent('$2.00');
    // Delivery is not chosen yet, so the total says it is before delivery.
    expect(within(summary).getByText('Total before delivery')).toBeTruthy();
  });

  it('explains what is missing before sending anything', async () => {
    renderRoutes(routes, '/checkout');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Place order' })).toBeEnabled());
    fireEvent.click(await screen.findByRole('button', { name: 'Place order' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Check the highlighted fields');
    await waitFor(() => expect(screen.getByLabelText('Full name')).toHaveFocus());
    expect(screen.getByRole('group', { name: 'Payment' })).toHaveAccessibleDescription('Choose how to pay.');
    expect(screen.getByText('Enter your name.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Dara' } });
    expect(screen.queryByText('Enter your name.')).toBeNull();
    expect(screen.getByText('Enter a phone number we can call.')).toBeTruthy();
    expect(orders).toEqual([]);
  });

  it('focuses the first missing field with a Khmer correction', async () => {
    renderRoutes(routes, '/checkout', { lang: 'km' });
    const place = await screen.findByRole('button', { name: 'បញ្ជាទិញ' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);
    const name = screen.getByLabelText('ឈ្មោះពេញ');
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAccessibleDescription('សូមបញ្ចូលឈ្មោះពេញរបស់អ្នក។');
    expect(orders).toHaveLength(0);
  });

  it('places a guest delivery order with a fresh idempotency key and goes to payment', async () => {
    const { router } = renderRoutes(routes, '/checkout');
    await fillGuestDelivery();
    await waitFor(() => expect(quotes.some((q) => q.shippingMethodId === 'pp_rider' && q.provinceCode === '12')).toBe(true));
    const summary = screen.getByRole('complementary', { name: 'Order summary' });
    expect(await within(summary).findByText('$97.50')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/pay/SC-260001'));
    const { body, key } = orders[0]!;
    expect(key).toMatch(/[0-9a-f-]{36}/);
    expect(body).toMatchObject({
      confirmedQuote: { version: QUOTE_EXTRA.quoteVersion, creditCents: 0 },
      contact: { name: 'Dara Sok', phone: '012 345 678', channel: 'phone' },
      fulfillment: 'delivery',
      shippingMethodId: 'pp_rider',
      paymentMethod: 'aba_khqr',
      acceptTerms: true,
      address: { recipientName: 'Dara Sok', phone: '012 345 678', provinceCode: '12', districtCode: '1201', communeCode: '120101', street: 'St 51, house 12' },
    });
    expect(JSON.parse(sessionStorage.getItem('sc.order.SC-260001')!)).toEqual({ token: 'tok-123', phone: '012 345 678' });
  });

  it('places a pickup order for cash at the store and goes to the order page', async () => {
    server.use(
      http.post(`${API}/v1/orders`, async ({ request }) => {
        orders.push({ body: (await request.json()) as Record<string, unknown>, key: request.headers.get('idempotency-key') });
        return HttpResponse.json({ order: order({ fulfillment: 'pickup', paymentMethod: 'cash_on_pickup', status: 'awaiting_pickup_payment' }), payment: null, paymentError: null, orderAccessToken: 'tok-9' }, { status: 201 });
      }),
    );
    const { router, queryClient } = renderRoutes(routes, '/checkout', { staleTime: 30_000 });
    const keys = [['me', 'orders', 1], ['me', 'orders', 2], ['me', 'order', 'SC-260001'], ['checkout', 'quote', 'km', {}], ['cart', 'km']];
    for (const key of keys) queryClient.setQueryData(key, {});
    queryClient.setQueryData(['me', 'order', 'OTHER'], {});
    fireEvent.change(await screen.findByLabelText('Full name'), { target: { value: 'Dara' } });
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '012345678' } });
    fireEvent.click(screen.getByRole('radio', { name: /Pick up in store/ }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Sen Sok Pitch Hub' }));
    fireEvent.click(screen.getByRole('radio', { name: /Cash when you pick up/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the terms/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Place order' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/order/SC-260001'));
    for (const key of keys) expect(queryClient.getQueryState(key)?.isInvalidated, String(key)).toBe(true);
    expect(queryClient.getQueryState(['me', 'order', 'OTHER'])?.isInvalidated).toBe(false);
    expect(orders[0]!.body).toMatchObject({ fulfillment: 'pickup', pickupBranchId: 'sensok', paymentMethod: 'cash_on_pickup' });
    expect(orders[0]!.body.address).toBeUndefined();
  });

  it('explains when delivery has no way to pay (cash-only shop) and switches to pickup', async () => {
    server.use(
      http.post(`${API}/v1/checkout/quote`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        const methods = body.fulfillment === 'pickup' ? ['cash_on_pickup'] : [];
        return HttpResponse.json({ ...cart([cartLine(1)]), ...QUOTE_EXTRA, paymentMethods: methods });
      }),
    );
    renderRoutes(routes, '/checkout');
    expect(await screen.findByText('Online payment is not available yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pick up in store instead' }));
    expect(screen.getByRole('radio', { name: /Pick up in store/ })).toBeChecked();
    expect(await screen.findByRole('radio', { name: /Cash when you pick up/ })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Online payment is not available yet')).toBeNull());
  });

  it('shows ABA PayWay and cards as "Not active" until the shop turns them on, and they cannot be chosen', async () => {
    server.use(http.post(`${API}/v1/checkout/quote`, () => HttpResponse.json({ ...cart([cartLine(1)]), ...QUOTE_EXTRA, paymentMethods: ['aba_khqr'] })));
    renderRoutes(routes, '/checkout');
    expect(await screen.findByRole('radio', { name: /KHQR/ })).toBeTruthy();
    expect(screen.getByText('ABA PayWay')).toBeTruthy();
    expect(screen.getByText('Credit or debit card')).toBeTruthy();
    expect(screen.getAllByText('Not active')).toHaveLength(2);
    expect(screen.queryByRole('radio', { name: /ABA PayWay|Credit or debit card/ })).toBeNull();
  });

  it("shows the server's field errors next to the fields", async () => {
    server.use(http.post(`${API}/v1/orders`, () => HttpResponse.json({ error: { code: 'validation_failed', message: 'Validation failed', details: [{ path: 'contact.phone', message: 'Enter a Cambodian mobile number.' }] } }, { status: 422 })));
    renderRoutes(routes, '/checkout');
    await fillGuestDelivery();
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    expect(await screen.findByText('Enter a Cambodian mobile number.')).toBeTruthy();
    expect(screen.getByLabelText('Phone number')).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps the same key when the connection fails and uses a new one after a refusal', async () => {
    let n = 0;
    server.use(
      http.post(`${API}/v1/orders`, ({ request }) => {
        orders.push({ body: {}, key: request.headers.get('idempotency-key') });
        n++;
        if (n === 1) return HttpResponse.json({ error: { code: 'internal', message: 'Busy' } }, { status: 503 });
        return HttpResponse.json({ error: { code: 'insufficient_stock', message: 'Only 1 left in EU 41.' } }, { status: 409 });
      }),
    );
    renderRoutes(routes, '/checkout');
    await fillGuestDelivery();
    const place = screen.getByRole('button', { name: 'Place order' });
    fireEvent.click(place);
    await screen.findByText('Busy');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus());
    fireEvent.click(place);
    expect(await screen.findByText('Only 1 left in EU 41.')).toBeTruthy();
    fireEvent.click(place);
    await waitFor(() => expect(orders.length).toBe(3));
    expect(orders[1]!.key).toBe(orders[0]!.key);
    expect(orders[2]!.key).not.toBe(orders[1]!.key);
  });

  it('allows a new key for edited details only after the first attempt is confirmed missing', async () => {
    let processing = true;
    server.use(
      http.post(`${API}/v1/checkout/recover`, ({ request }) => {
        expect(request.headers.get('idempotency-key')).toBe(orders[0]!.key);
        return HttpResponse.json({ status: processing ? 'processing' : 'missing' });
      }),
      http.post(`${API}/v1/orders`, ({ request }) => {
        orders.push({ body: {}, key: request.headers.get('idempotency-key') });
        return HttpResponse.json({ error: { code: 'internal', message: 'Busy' } }, { status: 503 });
      }),
    );
    renderRoutes(routes, '/checkout');
    await fillGuestDelivery();
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    await screen.findByText('Busy');
    fireEvent.change(screen.getByLabelText('Note for the shop (optional)'), { target: { value: 'Call first' } });
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    await screen.findByText(/previous order is still processing/);
    expect(orders).toHaveLength(1);
    processing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    await screen.findByText(/We found no previous order/);
    expect(orders).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(orders.length).toBe(2));
    expect(orders[1]!.key).not.toBe(orders[0]!.key);
  });

  it('says when the province list cannot load and offers a retry', async () => {
    server.use(http.get(`${API}/v1/geo/provinces`, () => HttpResponse.json({ error: { code: 'internal', message: 'x' } }, { status: 500 })));
    renderRoutes(routes, '/checkout');
    expect(await screen.findByText("The list of places didn't load.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Load the places again' })).toBeTruthy();
  });

  it('picks the only delivery option on its own once the province is known', async () => {
    renderRoutes(routes, '/checkout');
    fireEvent.change(await screen.findByLabelText('Full name'), { target: { value: 'Dara Sok' } });
    await screen.findByRole('option', { name: 'Phnom Penh' });
    fireEvent.change(screen.getByLabelText('Province or city'), { target: { value: '12' } });
    // Only the rider is available (the courier is not), so it is chosen without a tap.
    expect(await screen.findByRole('radio', { name: /Phnom Penh rider/ })).toBeChecked();
    await waitFor(() => expect(quotes.some((q) => q.shippingMethodId === 'pp_rider')).toBe(true));
  });

  it('drops a payment method the new quote no longer offers', async () => {
    let methods = ['aba_khqr', 'card', 'cash_on_pickup'];
    server.use(
      http.post(`${API}/v1/checkout/quote`, () => HttpResponse.json({ ...cart([cartLine(1)]), ...QUOTE_EXTRA, paymentMethods: methods })),
    );
    renderRoutes(routes, '/checkout');
    fireEvent.click(await screen.findByRole('radio', { name: /Pick up in store/ }));
    fireEvent.click(await screen.findByRole('radio', { name: /Cash when you pick up/ }));
    expect(screen.getByRole('radio', { name: /Cash when you pick up/ })).toBeChecked();
    methods = ['aba_khqr'];
    fireEvent.click(screen.getByRole('radio', { name: 'Sen Sok Pitch Hub' }));
    await waitFor(() => expect(screen.queryByRole('radio', { name: /Cash when you pick up/ })).toBeNull());
    expect(screen.getByRole('radio', { name: /^KHQR/ })).not.toBeChecked();
  });

  it('in the pickup-only pilot, sets pickup at the pilot store and cash without asking', async () => {
    server.use(
      http.post(`${API}/v1/checkout/quote`, async ({ request }) => {
        quotes.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json({ ...cart([cartLine(1)]), ...QUOTE_EXTRA, pickupOnly: true, pickupBranches: [{ id: 'sensok', name: 'Sen Sok Pitch Hub' }], paymentMethods: ['cash_on_pickup'] });
      }),
    );
    renderRoutes(routes, '/checkout');
    await waitFor(() => expect(screen.getByRole('radio', { name: /Pick up in store/ })).toBeChecked());
    expect(screen.queryByRole('radio', { name: /Delivery/ })).toBeNull();
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Sen Sok Pitch Hub' })).toBeChecked());
    await waitFor(() => expect(screen.getByRole('radio', { name: /Cash when you pick up/ })).toBeChecked());
    await waitFor(() => expect(quotes.at(-1)).toMatchObject({ fulfillment: 'pickup', pickupBranchId: 'sensok' }));
  });

  it('lets a member pick a saved address', async () => {
    server.use(
      http.post(`${API}/v1/auth/session`, () => HttpResponse.json(sessionFor())),
      http.get(`${API}/v1/me/addresses`, () => HttpResponse.json({ addresses: [ADDRESS] })),
    );
    renderRoutes(routes, '/checkout', { signedIn: true });
    expect(await screen.findByRole('radio', { name: /St 51, house 12/ })).toBeChecked();
    expect(screen.getByLabelText('Full name')).toHaveValue('Dara Sok');
    fireEvent.click(await screen.findByRole('radio', { name: /Phnom Penh rider/ }));
    fireEvent.click(screen.getByRole('radio', { name: /^KHQR/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the terms/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(orders.length).toBe(1));
    expect(orders[0]!.body).toMatchObject({ addressId: ADDRESS.id, contact: { name: 'Dara Sok', phone: '+85512345678' } });
  });

  it('lets a member spend store credit: the total drops, and it can be switched off', async () => {
    server.use(
      http.post(`${API}/v1/auth/session`, () => HttpResponse.json(sessionFor())),
      http.get(`${API}/v1/me/addresses`, () => HttpResponse.json({ addresses: [ADDRESS] })),
      http.get(`${API}/v1/me/credit`, () => HttpResponse.json({ balanceCents: 2000, history: [] })),
    );
    renderRoutes(routes, '/checkout', { signedIn: true });
    fireEvent.click(await screen.findByRole('radio', { name: /Phnom Penh rider/ }));
    const summary = screen.getByRole('complementary', { name: 'Order summary' });
    const box = await within(summary).findByRole('checkbox', { name: /Use my store credit \(\$20\.00\)/ });
    expect(box).toBeChecked();
    // $97.50 (items + delivery) less $20.00 credit.
    expect(await within(summary).findByText('$77.50')).toBeTruthy();
    expect(within(summary).getByText('−$20.00')).toBeTruthy();
    fireEvent.click(box);
    expect(await within(summary).findByText('$97.50')).toBeTruthy();
    fireEvent.click(box);
    expect(await within(summary).findByText('$77.50')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /^KHQR/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the terms/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(orders.length).toBe(1));
    expect(orders[0]!.body).toMatchObject({ useStoreCredit: true });
  });

  it('updates the totals when a promo code is applied at checkout', async () => {
    let promoOn = false;
    server.use(
      http.put(`${API}/v1/cart/promo`, () => {
        promoOn = true;
        return HttpResponse.json(cart([cartLine(1)], { totalCents: 8500, promo: { code: 'SAVE10', applied: true, message: '$10 off' }, discounts: [{ kind: 'promo', label: 'SAVE10', amountCents: 1000 }] }));
      }),
      http.post(`${API}/v1/checkout/quote`, () => {
        const c = promoOn ? cart([cartLine(1)], { totalCents: 8500, promo: { code: 'SAVE10', applied: true, message: '$10 off' }, discounts: [{ kind: 'promo', label: 'SAVE10', amountCents: 1000 }] }) : cart([cartLine(1)]);
        return HttpResponse.json({ ...c, ...QUOTE_EXTRA });
      }),
    );
    renderRoutes(routes, '/checkout', { staleTime: 30_000 });
    const summary = await screen.findByRole('complementary', { name: 'Order summary' });
    fireEvent.change(within(summary).getByLabelText('Promo code'), { target: { value: 'SAVE10' } });
    fireEvent.click(within(summary).getByRole('button', { name: 'Apply code' }));
    expect(await within(summary).findByText('Code SAVE10 applied')).toBeTruthy();
    expect(await within(summary).findByText('−$10.00')).toBeTruthy();
  });

  it('sends people with an empty bag back to the bag', async () => {
    server.use(http.get(`${API}/v1/cart`, () => HttpResponse.json(cart([]))));
    renderRoutes(routes, '/checkout');
    expect(await screen.findByRole('heading', { name: 'Your bag is empty' })).toBeTruthy();
  });
});

it.each([
  [201, '{"order":'],
  [201, '{}'],
  [201, ''],
  [408, ''],
  [409, JSON.stringify({ error: { code: 'request_in_progress', message: 'Still processing' } })],
] as const)('keeps the same order key after an uncertain response %i %s', async (status, response) => {
  server.use(http.post(`${API}/v1/orders`, ({ request }) => {
    orders.push({ body: {}, key: request.headers.get('idempotency-key') });
    return new HttpResponse(response, { status });
  }));
  renderRoutes(routes, '/checkout');
  await fillGuestDelivery();
  const place = screen.getByRole('button', { name: 'Place order' });
  fireEvent.click(place);
  await screen.findByRole('alert');
  fireEvent.click(place);
  await waitFor(() => expect(orders.length).toBe(2));
  expect(orders[0]!.key).toBeTruthy();
  expect(orders[1]!.key).toBe(orders[0]!.key);
});

it('checks an uncertain order before submitting edited details under a new key', async () => {
  server.use(
    http.post(`${API}/v1/orders`, ({ request }) => {
      orders.push({ body: {}, key: request.headers.get('idempotency-key') });
      return HttpResponse.error();
    }),
    http.post(`${API}/v1/checkout/recover`, ({ request }) => {
      expect(request.headers.get('idempotency-key')).toBe(orders[0]!.key);
      return HttpResponse.json({ status: 'placed', number: 'SC-260001', orderAccessToken: 'recovered' });
    }),
  );
  const { router } = renderRoutes(routes, '/checkout');
  await fillGuestDelivery();
  const place = screen.getByRole('button', { name: 'Place order' });
  fireEvent.click(place);
  await screen.findByRole('alert');
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Dara Lee' } });
  fireEvent.click(place);
  await waitFor(() => expect(router.state.location.pathname).toBe('/order/SC-260001'));
  expect(orders).toHaveLength(1);
});

it('recovers the committed guest order after refresh even with an empty bag', async () => {
  const key = crypto.randomUUID();
  sessionStorage.setItem('sc.pendingCheckout', key);
  server.use(
    http.get(`${API}/v1/cart`, () => HttpResponse.json(cart([]))),
    http.post(`${API}/v1/checkout/recover`, ({ request }) => {
      expect(request.headers.get('idempotency-key')).toBe(key);
      return HttpResponse.json({ status: 'placed', number: 'SC-260001', orderAccessToken: 'recovered' });
    }),
  );
  const { router, queryClient } = renderRoutes(routes, '/checkout', { staleTime: 30_000 });
  const keys = [['me', 'orders', 1], ['me', 'credit'], ['cart', 'km'], ['checkout', 'quote', 'km', {}]];
  for (const key of keys) queryClient.setQueryData(key, {});
  await waitFor(() => expect(router.state.location.pathname).toBe('/order/SC-260001'));
  for (const key of keys) expect(queryClient.getQueryState(key)?.isInvalidated, String(key)).toBe(true);
  expect(orders).toHaveLength(0);
  expect(sessionStorage.getItem('sc.pendingCheckout')).toBeNull();
  expect(JSON.parse(sessionStorage.getItem('sc.order.SC-260001')!).token).toBe('recovered');
});

it('blocks submission while a new pickup quote replaces the delivery quote', async () => {
  renderRoutes(routes, '/checkout');
  await fillGuestDelivery();
  let complete!: () => void;
  const waiting = new Promise<void>((resolve) => { complete = resolve; });
  server.use(http.post(`${API}/v1/checkout/quote`, async () => {
    await waiting;
    return HttpResponse.json({ ...cart([cartLine(1)]), ...QUOTE_EXTRA });
  }));
  fireEvent.click(screen.getByRole('radio', { name: /Pick up in store/ }));
  expect(screen.getByRole('button', { name: 'Place order' })).toBeDisabled();
  complete();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Place order' })).toBeEnabled());
});

it('refreshes a changed quote and requires confirmation before another order', async () => {
  server.use(http.post(`${API}/v1/orders`, () =>
    HttpResponse.json({ error: { code: 'quote_changed', message: 'Changed' } }, { status: 409 })));
  renderRoutes(routes, '/checkout');
  await fillGuestDelivery();
  await screen.findByText('$97.50');
  const before = quotes.length;
  fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
  await screen.findByText(/Review the updated total/);
  const terms = screen.getByRole('checkbox', { name: /I agree to the terms/ });
  await waitFor(() => expect(terms).toHaveFocus());
  expect(terms).toHaveAccessibleDescription(/Review the updated total/);
  await waitFor(() => expect(quotes.length).toBeGreaterThan(before));
  expect((document.getElementById('acceptTerms') as HTMLInputElement).checked).toBe(false);
});

it('shows Khmer pickup names and opening hours while keeping the quoted branch ID', async () => {
  server.use(http.get(`${API}/v1/branches`, () => HttpResponse.json({
    branches: [{ ...BRANCHES.branches[0], shortName: 'សែនសុខ', hours: '8:00–21:00' }],
  })));
  renderRoutes(routes, '/checkout', { lang: 'km' });
  fireEvent.click(await screen.findByRole('radio', { name: /មកយកនៅហាង/ }));
  const store = await screen.findByRole('radio', { name: 'សាខាសែនសុខ' });
  expect(screen.getByText('8:00–21:00')).toBeVisible();
  expect(screen.getByRole('radio', { name: 'Sonthormuk Flagship' })).toBeEnabled();
  fireEvent.click(store);
  await waitFor(() => expect(quotes.at(-1)).toMatchObject({ fulfillment: 'pickup', pickupBranchId: 'sensok' }));
});

it('shows a fully credited order immediately after visiting an already cached empty history', async () => {
  const placed = order({ status: 'confirmed', paymentStatus: 'paid' });
  const summary = {
    number: placed.number, status: 'confirmed', paymentStatus: 'paid', fulfillment: 'delivery', totalCents: 0,
    itemCount: 1, firstItem: { name: 'Product 1', imageUrl: null }, createdAt: '2026-11-20T00:00:00Z',
  };
  server.use(
    http.post(`${API}/v1/auth/session`, () => HttpResponse.json(sessionFor())),
    http.get(`${API}/v1/me/addresses`, () => HttpResponse.json({ addresses: [ADDRESS] })),
    http.get(`${API}/v1/me/credit`, () => HttpResponse.json({ balanceCents: 9750, history: [] })),
    http.post(`${API}/v1/orders`, () => HttpResponse.json({ order: placed, payment: null, paymentError: null }, { status: 201 })),
    http.get(`${API}/v1/orders/SC-260001`, () => HttpResponse.json({ order: placed, payment: null })),
    http.get(`${API}/v1/me/orders`, () => HttpResponse.json({ orders: [summary], total: 1, page: 1, pageSize: 20 })),
  );
  const { router, queryClient } = renderRoutes(routes, '/checkout', { signedIn: true, staleTime: 30_000 });
  fireEvent.click(await screen.findByRole('radio', { name: /Phnom Penh rider/ }));
  queryClient.setQueryData(['me', 'orders', 1], { orders: [], total: 0, page: 1, pageSize: 20 });
  expect(await screen.findByRole('checkbox', { name: /Use my store credit/ })).toBeChecked();
  fireEvent.click(screen.getByRole('radio', { name: /^KHQR/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the terms/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/order/SC-260001'));
  await router.navigate('/account/orders');
  expect(await screen.findByRole('link', { name: /SC-260001/ })).toBeVisible();
});

it('keeps an unresolved guest checkout key when recovery cannot find the order', async () => {
  const key = crypto.randomUUID();
  sessionStorage.setItem('sc.pendingCheckout', key);
  server.use(http.post(`${API}/v1/checkout/recover`, () => HttpResponse.json({ status: 'missing' })));
  renderRoutes(routes, '/checkout', { signedIn: true });
  expect(await screen.findByRole('link', { name: 'Track your order' })).toHaveAttribute('href', '/track');
  expect(screen.queryByRole('button', { name: 'Place order' })).toBeNull();
  expect(sessionStorage.getItem('sc.pendingCheckout')).toBe(key);
  expect(orders).toHaveLength(0);
});
