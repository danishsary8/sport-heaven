import { expect, test } from '@playwright/test';

test('old search and cart links open their current pages', async ({ page }) => {
  await page.goto('/#/search?q=boots&exact=1');
  await expect(page).toHaveURL(/\/search\?q=boots&exact=1$/);
  await page.goto('/#/cart');
  await expect(page).toHaveURL(/\/bag$/);
});
