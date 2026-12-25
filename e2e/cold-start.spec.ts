import { expect, test } from '@playwright/test';

test('home paints its responsive campaign before the application runs', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.route('**/*.js', (route) => route.abort());
  await page.goto('/');
  const hero = page.locator('#root [data-first-hero] img');
  await expect(hero).toBeVisible({ timeout: 3000 });
  await expect.poll(() => hero.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(requests.some((url) => url.includes('/v1/catalog/home?lang=en'))).toBe(true);
  expect(requests.some((url) => url.includes('/v1/catalog/menu?lang=en'))).toBe(true);
  await page.goto('/account');
  await expect(hero).toHaveCount(0);
});

test('React replaces the shell and reuses its image', async ({ page }) => {
  const images: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'image') images.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('.hero-slide h1')).toBeVisible();
  await expect(page.locator('[data-first-hero]')).toHaveCount(0);
  const src = await page.locator('.hero-slide img').first().evaluate((img: HTMLImageElement) => img.currentSrc);
  expect(images.filter((url) => url === src)).toHaveLength(1);
});
