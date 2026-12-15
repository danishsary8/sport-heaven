import { expect, test } from '@playwright/test';

test('Khmer shoppers can select a size and reach checkout from the bag', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sc.lang', 'km'));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/c/boots');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ស្បែកជើងបាល់ទាត់');
  await page.locator('main article a').first().click();
  const sizes = page.getByRole('radiogroup', { name: 'ទំហំ' });
  await sizes.locator('input:not([disabled])').first().check({ force: true });
  await page.getByRole('button', { name: 'ដាក់ក្នុងកន្ត្រក' }).last().click();
  await expect(page.getByText('បានដាក់ក្នុងកន្ត្រក').first()).toBeVisible();
  await page.goto('/bag');
  await page.getByRole('link', { name: 'បញ្ជាទិញ', exact: true }).first().click();
  await expect(page.getByLabel('ឈ្មោះពេញ').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'km');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
