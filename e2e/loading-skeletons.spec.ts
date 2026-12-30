import { expect, test } from '@playwright/test';
import { nav, signInAs, testPhone } from './helpers';

test('the product skeleton fits a phone and clears when data arrives', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const list = await page.request.get('/v1/catalog/products?pageSize=12');
  expect(list.ok()).toBe(true);
  // The first eight products may have a build-time photo preview instead.
  const product = (await list.json()).products[11];
  const pattern = '**/v1/catalog/products/' + product.slug + '?*';
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route(pattern, async (route) => {
    await pending;
    await route.continue();
  });
  try {
    await page.goto('/p/' + product.slug, { waitUntil: 'commit' });
    const bones = page.locator('main [aria-busy="true"] .skeleton:visible');
    await expect(bones.first()).toBeVisible();
    expect(await bones.first().evaluate((el) => getComputedStyle(el).animationName === 'none'
      || parseFloat(getComputedStyle(el).animationDuration) < 0.001)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.getByRole('button', { name: 'Add to bag' })).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByRole('heading', { level: 1, name: product.name, exact: true })).toBeVisible();
  await expect(page.locator('main [aria-busy="true"] .skeleton:visible')).toHaveCount(0);
});

test('desktop admin product rows reserve space while the list is pending', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, testPhone('011'), 'admin');
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/v1/admin/products?*', async (route) => {
    await pending;
    await route.continue();
  });
  try {
    await nav(page, '/admin/products');
    const rows = page.locator('[data-skeleton="admin-rows"]');
    await expect(rows).toBeVisible();
    await expect(rows).toHaveAttribute('aria-hidden', 'true');
    await expect(rows.locator('.skeleton').first()).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.locator('[data-skeleton="admin-rows"]')).toHaveCount(0);
});

test('tracking shows a form-shaped fallback while its route code loads', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/assets/TrackPage-*.js', async (route) => {
    await pending;
    await route.continue();
  });
  try {
    await page.goto('/track', { waitUntil: 'commit' });
    const fallback = page.locator('main [aria-busy="true"]');
    await expect(fallback.locator('.skeleton').first()).toBeVisible();
    await expect(fallback.getByRole('status')).toHaveText('Loading…');
    await expect(fallback.getByRole('textbox')).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByRole('button', { name: 'Find order' })).toBeVisible();
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
});
