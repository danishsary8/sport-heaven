import { expect, test } from '@playwright/test';

test('first visit recovers from a waking catalog without clicking retry', async ({ page }) => {
  let attempts = 0;
  await page.route('**/v1/catalog/home*', async (route) => {
    if (++attempts <= 4) {
      await route.fulfill({ status: attempts === 1 ? 429 : 503, contentType: 'text/html', body: 'Starting' });
    } else {
      await route.continue();
    }
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Wear your nation' })).toBeVisible();
  const preview = page.getByRole('region', { name: 'Product preview' });
  await expect(preview.getByRole('link').first()).toBeVisible({ timeout: 5000 });
  await expect(preview.getByRole('button')).toHaveCount(0);
  await expect(page.getByText(/Still loading/)).toBeVisible({ timeout: 14_000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(page.locator('main article a').first()).toBeVisible({ timeout: 15_000 });
  await expect(preview).toHaveCount(0);
  expect(attempts).toBe(5);
});

test('starts the Khmer catalog before the application bundle and reuses the response', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sc.lang', 'km'));
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/assets/*.js', async (route) => {
    await blocked;
    await route.continue();
  });
  const reads: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/v1/catalog/home?')) reads.push(req.url());
  });
  const early = page.waitForResponse('**/v1/catalog/home?lang=km', { timeout: 8000 });
  await page.goto('/', { waitUntil: 'commit' });
  try {
    expect((await early).status()).toBe(200);
  } finally {
    release();
  }
  await expect(page.locator('main article a').first()).toBeVisible();
  expect(reads).toHaveLength(1);
});

test('home, shop and preview product remain browsable after catalog requests fail', async ({ page }) => {
  await page.route('**/v1/catalog/**', route =>
    route.fulfill({ status: 429, headers: { 'Retry-After': '120' }, body: 'Busy' }),
  );
  await page.goto('/');
  const preview = page.getByRole('region', { name: 'Product preview' });
  await expect(page.getByRole('button', { name: 'Try again' }).first()).toBeVisible();
  await expect(preview.getByRole('link').first()).toBeVisible();
  await page.goto('/shop');
  await expect(preview.getByRole('link').first()).toBeVisible();
  const card = preview.getByRole('link').first();
  const name = (await card.innerText()).trim();
  await card.click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to bag' })).toHaveCount(0);
});
