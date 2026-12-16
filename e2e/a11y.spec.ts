import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { nav, signInAs, testPhone } from './helpers';

/** Runs axe (WCAG 2 A and AA) on the page as it is now; serious and critical violations fail the test. */
async function audit(page: Page, name: string): Promise<string[]> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${name}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
}

test('shop pages have no serious accessibility problems', async ({ page }) => {
  const found: string[] = [];
  await page.goto('/');
  found.push(...(await audit(page, 'home')));

  await page.goto('/c/boots');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  found.push(...(await audit(page, 'listing')));

  await page.locator('main article a').first().click();
  await expect(page).toHaveURL(/\/p\//);
  found.push(...(await audit(page, 'product')));

  await page.getByRole('radiogroup', { name: 'Size' }).locator('input:not([disabled])').first().check({ force: true });
  await page.getByRole('button', { name: 'Add to bag' }).last().click();
  await expect(page.getByText('Added to bag')).toBeVisible();
  await page.goto('/bag');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  found.push(...(await audit(page, 'bag')));

  await page.goto('/checkout');
  await expect(page.getByRole('heading', { level: 1, name: 'Checkout' })).toBeVisible();
  found.push(...(await audit(page, 'checkout')));

  await page.goto('/sign-in');
  await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  found.push(...(await audit(page, 'sign-in')));

  expect(found).toEqual([]);
});

test('account and admin pages have no serious accessibility problems', async ({ page }) => {
  const found: string[] = [];
  await signInAs(page, testPhone('011'), 'admin');
  found.push(...(await audit(page, 'account')));

  await nav(page, '/admin');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).toHaveTitle(/Overview \(admin\) \| Sport Heaven/);
  await expect(page.locator('head title')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Takings by day' }).locator('svg.recharts-surface').first()).toBeVisible();
  found.push(...(await audit(page, 'admin overview')));
  await page.getByRole('combobox', { name: 'Chart metric' }).selectOption('paidOrders');
  const trend = page.getByRole('region', { name: 'Paid orders by day' });
  await trend.getByText('Daily breakdown').click();
  await expect(trend.getByRole('table').locator('tbody tr')).toHaveCount(14);
  found.push(...(await audit(page, 'daily sales table')));

  expect(found).toEqual([]);
});

test('admins can review retention and estimate profit with the live reports API', async ({ page }) => {
  await signInAs(page, testPhone('011'), 'admin');
  await nav(page, '/admin/reports');
  await expect(page.getByRole('region', { name: 'Customer retention' })).toBeVisible();
  const estimate = page.getByRole('region', { name: 'Profit estimate' });
  for (const label of ['Cost of goods sold', 'Delivery expenses', 'Other expenses']) {
    await estimate.getByLabel(label).fill('0');
  }
  await expect(estimate.getByRole('status')).toContainText('Estimated profit');
  expect(await audit(page, 'sales reports')).toEqual([]);
});
