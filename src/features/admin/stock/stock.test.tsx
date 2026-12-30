import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../../app/routes';
import { configureApi } from '../../../lib/api';
import { adminBase } from '../../../test/admin';
import { API, server, setupMsw } from '../../../test/msw';
import { renderRoutes } from '../../../test/render';

setupMsw();

const V41 = '0dab0bf9-581e-49c2-bb39-36adf6797122';
const size = (id: string, label: string, onHand: number, reserved: number, extra: Partial<{ needsCount: boolean; low: boolean }> = {}) => ({
  id, priceCents: 4990, sku: `PRED-${label.replace(' ', '')}`, size: label, color: 'Red', branchId: 'sensok', onHand, reserved, available: onHand - reserved, needsCount: false, low: false, ...extra,
});
const LIST = {
  branchId: 'sensok',
  view: 'all',
  page: 1,
  pageSize: 20,
  total: 1,
  counts: { all: 1, low: 1, out: 0, count: 1 },
  products: [
    {
      id: 'p1',
      slug: 'predator',
      name: 'Predator Elite FG',
      status: 'active',
      category: 'Football Boots',
      imageUrl: null,
      variants: [size('60981c81-5e86-4baf-84e2-cddd1b9083db', 'EU 40', 7, 0), size(V41, 'EU 41', 2, 1, { low: true, needsCount: true })],
    },
  ],
};

let lists: URLSearchParams[] = [];
let posts: { path: string; body: unknown }[] = [];

beforeEach(() => {
  lists = [];
  posts = [];
  configureApi({ baseUrl: API });
  server.use(
    ...adminBase('staff'),
    http.get(`${API}/v1/admin/stock/list`, ({ request }) => {
      lists.push(new URL(request.url).searchParams);
      return HttpResponse.json(LIST);
    }),
    http.get(`${API}/v1/admin/stock/movements`, () =>
      HttpResponse.json({ movements: [{ id: '1', branchId: 'sensok', deltaOnHand: -1, deltaReserved: 0, reason: 'counter_sale', refId: 'S-1', note: null, actorUserId: 'u1', createdAt: '2026-11-26T08:00:00Z' }] }),
    ),
    http.post(`${API}/v1/admin/stock/:action`, async ({ request, params }) => {
      const body = await request.json();
      posts.push({ path: String(params.action), body });
      return HttpResponse.json(params.action === 'sale' ? { saleId: 'S-2', lines: [] } : params.action === 'restock' ? { refId: 'RESTOCK-1', sizes: 1, units: 3 } : { stock: {}, delta: 1 });
    }),
  );
});

async function open(path = '/admin/stock') {
  renderRoutes(routes, path, { signedIn: true });
  return screen.findByRole('row', { name: /EU 41/ });
}

describe('stock screen', () => {
  it('opens on every product at my store, without a search', async () => {
    const row = await open();
    expect(lists[0]!.get('branchId')).toBe('sensok');
    expect(lists[0]!.get('view')).toBe('all');
    expect(within(row).getByText('Low')).toBeTruthy();
    expect(within(row).getByText('To count')).toBeTruthy();
  });

  it('hides the previous store’s stock controls while switching stores', async () => {
    server.use(...adminBase('admin'));
    await open();
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    server.use(http.get(`${API}/v1/admin/stock/list`, async () => {
      await pending;
      return HttpResponse.json({ ...LIST, branchId: 'sonthormuk' });
    }));
    try {
      fireEvent.change(screen.getByLabelText('Store'), { target: { value: 'sonthormuk' } });
      expect(screen.queryByRole('button', { name: 'Sell EU 41' })).toBeNull();
    } finally {
      release();
    }
    await screen.findByRole('button', { name: 'Sell EU 41' });
  });

  it('searches as you type and filters to what needs attention', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Scan or search'), { target: { value: 'pred' } });
    await waitFor(() => expect(lists.at(-1)!.get('q')).toBe('pred'));
    fireEvent.click(screen.getByRole('button', { name: /Running low/ }));
    await waitFor(() => expect(lists.at(-1)!.get('view')).toBe('low'));
    expect(lists.at(-1)!.get('q')).toBe('pred');
  });

  it('steps back when a later page has emptied, instead of saying the list is empty', async () => {
    // Page 3 of "To count" emptied as its sizes were counted; 25 products (2 pages) still wait.
    server.use(
      http.get(`${API}/v1/admin/stock/list`, ({ request }) => {
        const query = new URL(request.url).searchParams;
        lists.push(query);
        return HttpResponse.json(query.get('page') === '3' ? { ...LIST, page: 3, total: 25, products: [] } : { ...LIST, page: Number(query.get('page')), total: 25 });
      }),
    );
    const { router } = renderRoutes(routes, '/admin/stock?view=count&page=3', { signedIn: true });
    await screen.findByRole('row', { name: /EU 41/ });
    expect(lists.at(-1)!.get('page')).toBe('2');
    expect(new URLSearchParams(router.state.location.search).get('page')).toBe('2');
    expect(screen.queryByText('Every size has been counted.')).toBeNull();
  });

  it('opens on the store a link names, for admins', async () => {
    server.use(...adminBase('admin'));
    await open('/admin/stock?q=PRED-EU41&branch=sonthormuk');
    expect(lists[0]!.get('branchId')).toBe('sonthormuk');
    expect(screen.getByLabelText('Store')).toHaveValue('sonthormuk');
  });

  it('opens on a filter from a link', async () => {
    await open('/admin/stock?view=count');
    expect(lists[0]!.get('view')).toBe('count');
    expect(screen.getByRole('button', { name: /To count/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('records a counter sale', async () => {
    const row = await open();
    fireEvent.click(within(row).getByRole('button', { name: 'Sell EU 41' }));
    const sale = screen.getByRole('region', { name: 'Sale' });
    expect(within(sale).getByText('PRED-EU41')).toBeTruthy();
    // Only one EU 41 is free (two on the shelf, one held), so the sale cannot take a second.
    expect(within(row).getByRole('button', { name: 'Sell EU 41' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(within(sale).getByRole('button', { name: 'Record sale of 1 item' }));
    await waitFor(() => expect(posts).toEqual([{ path: 'sale', body: { idempotencyKey: expect.any(String), tender: "cash", branchId: 'sensok', lines: [{ variantId: V41, qty: 1, expectedPriceCents: 4990 }] } }]));
    expect(await screen.findByText('Sale recorded')).toBeTruthy();
  });

  it('shows why a sale was refused', async () => {
    server.use(http.post(`${API}/v1/admin/stock/sale`, () => HttpResponse.json({ error: { code: 'insufficient_stock', message: 'Online order SC-2611-ZZZZZ holds the last unit.' } }, { status: 409 })));
    const row = await open();
    fireEvent.click(within(row).getByRole('button', { name: 'Sell EU 41' }));
    fireEvent.click(screen.getByRole('button', { name: 'Record sale of 1 item' }));
    expect(await screen.findByText('Online order SC-2611-ZZZZZ holds the last unit.')).toBeTruthy();
  });

  it('counts a size by the number on the shelf, with a reason', async () => {
    const row = await open();
    fireEvent.click(within(row).getByRole('button', { name: 'Count EU 41' }));
    const dialog = await screen.findByRole('dialog', { name: 'Count EU 41' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'One more' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'One more' }));
    expect(within(dialog).getByText('2 will be added')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delivery received' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save count' }));
    await waitFor(() => expect(posts).toEqual([{ path: 'count', body: { variantId: V41, branchId: 'sensok', count: 4, note: 'Delivery received' } }]));
  });

  it('will not count below what online orders hold', async () => {
    const row = await open();
    fireEvent.click(within(row).getByRole('button', { name: 'Count EU 41' }));
    const dialog = await screen.findByRole('dialog', { name: 'Count EU 41' });
    fireEvent.change(within(dialog).getByLabelText('On the shelf now'), { target: { value: '0' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save count' }));
    expect(await within(dialog).findByText(/held for online orders, so the count can't be below 1/)).toBeTruthy();
    expect(posts).toEqual([]);
  });

  it('transfers to another store', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Transfer EU 40' }));
    const dialog = await screen.findByRole('dialog', { name: 'Transfer EU 40' });
    await within(dialog).findByRole('option', { name: 'Sonthormuk' });
    fireEvent.change(within(dialog).getByLabelText('To store'), { target: { value: 'sonthormuk' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Transfer' }));
    await waitFor(() => expect(posts).toEqual([{ path: 'transfer', body: { variantId: '60981c81-5e86-4baf-84e2-cddd1b9083db', from: 'sensok', to: 'sonthormuk', qty: 1 } }]));
  });

  it('offers a retry instead of a blank history when movement loading fails', async () => {
    const row = await open();
    server.use(http.get(`${API}/v1/admin/stock/movements`, () =>
      HttpResponse.json({ error: { code: 'unavailable', message: 'History unavailable' } }, { status: 503 })));
    fireEvent.click(within(row).getByRole('button', { name: 'History EU 41' }));
    const dialog = await screen.findByRole('dialog', { name: 'History of PRED-EU41' });
    const retry = await within(dialog).findByRole('button', { name: /retry|try again/i });
    server.use(http.get(`${API}/v1/admin/stock/movements`, () => HttpResponse.json({ movements: [] })));
    fireEvent.click(retry);
    expect(await within(dialog).findByText('No movements yet.')).toBeTruthy();
  });

  it('shows the movement history of a size', async () => {
    const row = await open();
    fireEvent.click(within(row).getByRole('button', { name: 'History EU 41' }));
    const dialog = await screen.findByRole('dialog', { name: 'History of PRED-EU41' });
    expect(await within(dialog).findByText('Counter sale')).toBeTruthy();
  });

  it('ticks every size in the list across all pages, keeping the filters', async () => {
    const all = Array.from({ length: 60 }, (_, i) => ({ ...LIST.products[0]!, id: `p${i}`, name: `Boot ${i}`, variants: [size(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, 'EU 40', 3, 0)] }));
    server.use(
      http.get(`${API}/v1/admin/stock/list`, ({ request }) => {
        const sp = new URL(request.url).searchParams;
        lists.push(sp);
        const page = Number(sp.get('page') ?? 1);
        const per = Number(sp.get('pageSize') ?? 20);
        return HttpResponse.json({ ...LIST, total: 60, page, pageSize: per, products: all.slice((page - 1) * per, page * per) });
      }),
    );
    renderRoutes(routes, '/admin/stock?category=boots', { signedIn: true });
    await screen.findByRole('region', { name: 'Boot 0' });
    fireEvent.click(screen.getByRole('button', { name: 'Restock' }));
    lists = [];
    fireEvent.click(screen.getByRole('button', { name: 'Tick every size in this list (60 products)' }));
    expect(await screen.findByRole('heading', { name: 'Restock 60 sizes' })).toBeTruthy();
    expect(lists.map((l) => [l.get('page'), l.get('pageSize'), l.get('category'), l.get('view'), l.get('branchId')])).toEqual([
      ['1', '50', 'boots', 'all', 'sensok'],
      ['2', '50', 'boots', 'all', 'sensok'],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Untick all 60 sizes' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Restock \d+ size/ })).toBeNull());
  });

  it.each([false, true])('restocks in parts of 500 without repeating confirmed sizes (retry %s)', async (retry) => {
    const all = Array.from({ length: 520 }, (_, i) => ({ ...LIST.products[0]!, id: `p${i}`, name: `Boot ${i}`, variants: [size(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, 'EU 40', 3, 0)] }));
    server.use(
      http.get(`${API}/v1/admin/stock/list`, ({ request }) => {
        const sp = new URL(request.url).searchParams;
        const page = Number(sp.get('page') ?? 1);
        const per = Number(sp.get('pageSize') ?? 20);
        return HttpResponse.json({ ...LIST, total: 520, page, pageSize: per, products: all.slice((page - 1) * per, page * per) });
      }),
      http.post(`${API}/v1/admin/stock/restock`, async ({ request }) => {
        const body = (await request.json()) as { lines: unknown[] };
        posts.push({ path: 'restock', body });
        if (retry && posts.length === 2) return new HttpResponse(null, { status: 503 });
        return HttpResponse.json({ refId: 'R', sizes: body.lines.length, units: body.lines.length * 2 });
      }),
    );
    renderRoutes(routes, '/admin/stock', { signedIn: true });
    await screen.findByRole('region', { name: 'Boot 0' });
    fireEvent.click(screen.getByRole('button', { name: 'Restock' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tick every size in this list (520 products)' }));
    const bar = await screen.findByRole('region', { name: 'Restock 520 sizes' });
    fireEvent.change(within(bar).getByLabelText('Add to each'), { target: { value: '2' } });
    fireEvent.click(within(bar).getByRole('button', { name: /^Add/ }));
    await waitFor(() => expect(posts.map((p) => (p.body as { lines: unknown[] }).lines.length)).toEqual([500, 20]));
    if (retry) {
      const remaining = await screen.findByRole('region', { name: 'Restock 20 sizes' });
      fireEvent.click(within(remaining).getByRole('button', { name: /^Add/ }));
      expect(await screen.findByText('Added 2 to 20 sizes (40 units)')).toBeTruthy();
      expect(posts[2]).toEqual(posts[1]);
      return;
    }
    expect(await screen.findByText('Added 2 to 520 sizes (1040 units)')).toBeTruthy();
  }, 20_000);

  it('restocks the ticked sizes with the same amount each', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Restock' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Restock every size of Predator Elite FG' }));
    const bar = screen.getByRole('region', { name: 'Restock 2 sizes' });
    fireEvent.click(within(bar).getByRole('button', { name: 'One more each' }));
    fireEvent.click(within(bar).getByRole('button', { name: 'One more each' }));
    fireEvent.change(within(bar).getByLabelText('Note (optional)'), { target: { value: 'Delivery 27 Nov' } });
    // Unticking one size leaves one to restock.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Restock EU 40' }));
    const one = screen.getByRole('region', { name: 'Restock 1 size' });
    fireEvent.click(within(one).getByRole('button', { name: 'Add 3 to each (3 units)' }));
    await waitFor(() => expect(posts).toEqual([{ path: 'restock', body: { branchId: 'sensok', lines: [{ variantId: V41, qty: 3 }], note: 'Delivery 27 Nov' } }]));
  });
});

it('reuses the attempt after a lost response and rotates it after success', async () => {
  const keys: string[] = [];
  server.use(http.post(`${API}/v1/admin/stock/sale`, async ({ request }) => {
    keys.push((await request.json() as { idempotencyKey: string }).idempotencyKey);
    return keys.length === 1 ? HttpResponse.error() : HttpResponse.json({ saleId: 'S-2', lines: [] });
  }));
  const row = await open();
  const add = () => fireEvent.click(within(row).getByRole('button', { name: 'Sell EU 41' }));
  const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Record sale of 1 item' }));
  add();
  submit();
  await screen.findByText(/retry this sale/i);
  submit();
  await screen.findByText('Sale recorded');
  add();
  submit();
  await waitFor(() => expect(keys).toHaveLength(3));
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

it('shows a QR receipt and requires a note for a daily discrepancy', async () => {
  const receipt = { tender: 'qr', totalCents: 4990, at: '2026-12-22T04:00:00Z', items: [{ sku: 'PRED-EU41', qty: 1, unitCents: 4990, name: 'Predator', size: 'EU 41' }] };
  const summary = { branchId: 'sensok', date: '2026-12-22', cashCents: 0, qrCents: 4990, sales: [{ saleId: 'SALE-123', receipt }], closed: null };
  let submitted: unknown;
  server.use(
    http.post(`${API}/v1/admin/stock/sale`, async ({request}) => {
      const body = await request.json() as { tender: string };
      return HttpResponse.json({ saleId: 'SALE-123', receipt: { ...receipt, tender: body.tender }, lines: [] });
    }),
    http.get(`${API}/v1/admin/stock/day`, () => HttpResponse.json(summary)),
    http.post(`${API}/v1/admin/stock/day`, async ({request}) => {
      submitted = await request.json();
      return HttpResponse.json({ ...summary, closed: { countedCash: 0, countedQr: 4900, cashDifference: 0, qrDifference: -90, note: 'Short', at: receipt.at } });
    }),
  );
  const row = await open();
  fireEvent.click(within(row).getByRole('button', { name: 'Sell EU 41' }));
  fireEvent.change(screen.getByLabelText('Tender'), { target: { value: 'qr' } });
  fireEvent.click(screen.getByRole('button', { name: 'Record sale of 1 item' }));
  expect(await screen.findByText(/QR · \$49.90/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Daily close' }));
  fireEvent.change(await screen.findByLabelText('Cash counted (USD)'), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText('QR confirmed (USD)'), { target: { value: '49' } });
  const close = screen.getByRole('button', { name: 'Confirm and close day' });
  expect(close.hasAttribute('disabled')).toBe(true);
  fireEvent.change(screen.getByLabelText('Reconciliation note'), { target: { value: 'Short' } });
  fireEvent.click(close);
  await screen.findByText(/Day closed/);
  expect(submitted).toMatchObject({ branchId: 'sensok', saleCount: 1, date: summary.date, countedCash: 0, countedQr: 4900, note: 'Short' });
});

it('restores the exact pending QR request after remount', async () => {
  const bodies: unknown[] = [];
  server.use(http.post(`${API}/v1/admin/stock/sale`, async ({ request }) => {
    bodies.push(await request.json());
    return bodies.length === 1 ? HttpResponse.error() : HttpResponse.json({ saleId: 'S-3', lines: [] });
  }));
  const row = await open();
  fireEvent.click(within(row).getByRole('button', { name: 'Sell EU 41' }));
  fireEvent.change(screen.getByLabelText('Tender'), { target: { value: 'qr' } });
  const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Record sale of 1 item' }));
  submit();
  await screen.findByText(/retry this sale/i);
  cleanup();
  await open();
  expect(screen.getByLabelText('Tender').hasAttribute('disabled')).toBe(true);
  submit();
  await screen.findByText('Sale recorded');
  expect(bodies[0]).toMatchObject({ tender: 'qr', idempotencyKey: expect.any(String) });
  expect(bodies[1]).toEqual(bodies[0]);
});
