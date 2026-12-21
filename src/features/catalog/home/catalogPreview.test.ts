import { afterEach, expect, it, vi } from 'vitest';
import { catalogPreview } from '../../../../scripts/catalog-preview';

afterEach(() => vi.unstubAllGlobals());

it('ships only public links and local images without stale prices or stock', async () => {
  const card = { slug: 'boots', name: 'Boots', imageUrl: '/assets/catalog/boots.jpg' };
  const products = [
    { ...card, availability: 'out', priceCents: 2000 },
    { ...card, slug: '../checkout' },
    { ...card, imageUrl: 'https://example.com/image.jpg' },
  ];
  vi.stubGlobal('fetch', async () => Response.json({ products }));
  expect(await catalogPreview('https://shop.example')).toEqual([card]);
});

it('allows a build to complete even if the live service is unavailable', async () => {
  vi.stubGlobal('fetch', async () => new Response('Busy', { status: 503 }));
  expect(await catalogPreview('https://shop.example')).toEqual([]);
});
