import { expect, test } from '@playwright/test';

test('sign-in stays usable on narrow phones, landscape and desktop', async ({ page }) => {
  await page.goto('/sign-in');
  const email = page.getByRole('tab', { name: 'Email' });
  const google = page.getByRole('button', { name: 'Continue with Google' });
  await expect(email).toHaveAttribute('aria-selected', 'true');
  await expect(google).toHaveText('Continue with Google');
  await expect(page.getByRole('button', { name: /Facebook/ })).toHaveCount(0);
  for (const viewport of [{ width: 320, height: 700 }, { width: 375, height: 812 }, { width: 844, height: 390 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await expect(google).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    const bounds = await google.boundingBox();
    expect(bounds?.height).toBeGreaterThanOrEqual(44);
    if (viewport.height >= 700) expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
  }
  await email.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Phone' })).toBeFocused();
  await expect(page.getByLabel('Phone number')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(email).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toBeVisible();
});

test('the announcement is above the homepage header and stays dismissed on reload', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const announcement = page.getByRole('complementary', { name: 'Fresh kits, boots and more' });
  const header = page.getByRole('banner');
  await expect(announcement.getByRole('link', { name: 'Shop new arrivals' })).toHaveAttribute('href', '/collections/new-arrivals');
  const bar = await announcement.boundingBox();
  const before = await header.boundingBox();
  expect(before!.y).toBe(bar!.y + bar!.height);
  await page.goto('/shop');
  await expect(announcement).toHaveCount(0);
  await page.goto('/');
  await announcement.getByRole('button', { name: 'Dismiss shop announcement' }).click();
  await expect(announcement).toHaveCount(0);
  expect((await header.boundingBox())!.y).toBe(0);
  await page.reload();
  await expect(announcement).toHaveCount(0);
  await expect(header).toBeVisible();
});
