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
