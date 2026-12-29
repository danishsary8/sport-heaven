import { expect, test } from '@playwright/test';

test('Back restores a third-page product and a deep URL reload fills the same range', async ({ page }) => {
  await page.goto('/shop');
  const cards = page.locator('main article');
  for (const count of [48, 72]) {
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect(cards).toHaveCount(count);
  }
  const card = cards.nth(60).locator('a').first();
  const href = await card.getAttribute('href');
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await expect(page).toHaveURL(/\/p\//);
  await page.goBack();
  await expect(page).toHaveURL(/\/shop\?page=3$/);
  await expect(cards).toHaveCount(72);
  const restored = page.locator('main article a').and(page.locator(`[href="${href}"]`));
  await expect(restored).toBeInViewport();
  await page.reload();
  await expect(cards).toHaveCount(72);
});
