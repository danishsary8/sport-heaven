import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { helpTopic, TOPICS } from './helpContent';
import { routes } from '../../app/routes';
import { configureApi } from '../../lib/api';
import { BRANCHES, MENU } from '../../test/fixtures';
import { API, server, setupMsw } from '../../test/msw';
import { renderRoutes } from '../../test/render';

setupMsw();

beforeEach(() => {
  configureApi({ baseUrl: API });
  server.use(
    http.get(`${API}/v1/checkout/policy`, () => HttpResponse.json({
      exchangeDays: 30, refundDays: 14, pickupOnly: false,
      rider: { feeCents: 200, freeOverCents: 5000 }, courier: { feeCents: 200, freeOverCents: null },
    })),
    http.get(`${API}/v1/catalog/menu`, () => HttpResponse.json(MENU)),
    http.get(`${API}/v1/branches`, () => HttpResponse.json(BRANCHES)),
    http.get(`${API}/v1/cart`, () => HttpResponse.json({ cart: { lines: [] } })),
  );
});

describe('stores and help', () => {
  it('lists each store with hours, phone and a Google Maps link', async () => {
    renderRoutes(routes, '/stores');
    expect(await screen.findByRole('heading', { level: 1, name: 'Our stores' })).toBeTruthy();
    const store = (await screen.findByRole('heading', { level: 2, name: 'Sport Heaven Sen Sok' })).closest('article')!;
    expect(within(store).getByRole('link', { name: /012 000 001/ })).toHaveAttribute('href', 'tel:012000001');
    expect(within(store).getByRole('link', { name: 'Open Sport Heaven Sen Sok in Google Maps' }).getAttribute('href')).toContain('11.58');
  });

  it('shows the help topics and the returns rules', async () => {
    renderRoutes(routes, '/help');
    expect(await screen.findByRole('heading', { level: 1, name: 'Help' })).toBeTruthy();
    within(screen.getByRole('main')).getByRole('link', { name: /^Returns and exchanges/ }).click();
    expect(await screen.findByRole('heading', { level: 1, name: 'Returns and exchanges' })).toBeTruthy();
    expect((await screen.findAllByText(/30 days/)).length).toBeGreaterThan(0);
  });

  it('explains in About that the products are Grade A replicas, in English and Khmer', async () => {
    renderRoutes(routes, '/help/about');
    expect(await screen.findByRole('heading', { name: 'Our products' })).toBeTruthy();
    expect(screen.getByText(/Grade A replicas: high-quality copies, not official products of the clubs or brands shown/)).toBeTruthy();
  });

  it('gives the current delivery prices and the privacy promise', async () => {
    renderRoutes(routes, '/help/delivery');
    expect(await screen.findByText(/Delivery is \$2\.00, free on orders of \$50/)).toBeTruthy();
    expect(screen.getByText(/costs \$2\.00/)).toBeTruthy();
  });

  it('marks the terms as a draft waiting for review', async () => {
    renderRoutes(routes, '/help/terms');
    expect(await screen.findByText(/Draft: waiting for the owner's review/)).toBeTruthy();
  });

  it('sends unknown help topics to the 404 page', async () => {
    renderRoutes(routes, '/help/nope');
    expect(await screen.findByRole('heading', { name: "This page doesn't exist" })).toBeTruthy();
  });
});

it('reads edited return windows instead of displaying the original defaults', async () => {
  server.use(http.get(`${API}/v1/checkout/policy`, () => HttpResponse.json({ exchangeDays: 21, refundDays: 7 })));
  renderRoutes(routes, '/help/returns');
  expect(await screen.findByText(/refund within 7 days/)).toBeTruthy();
  expect(screen.getByText(/size within 21 days/)).toBeTruthy();
});

it.each(TOPICS)('provides Khmer copy and preserves the draft status for %s', (id) => {
  const { topic, englishOnly } = helpTopic(id, 'km');
  expect(englishOnly).toBe(false);
  expect(topic.draft).toBe(helpTopic(id, 'en').topic.draft);
  const strings = [topic.title, topic.summary, ...topic.blocks.flatMap(b => [b.heading, ...b.text ?? [], ...b.list ?? []])];
  for (const value of strings) {
    if (value !== undefined) expect(value).toMatch(/\p{Script=Khmer}/u);
  }
});
