import { expect, test } from '@playwright/test';

for (const lang of ['en', 'km']) {
  test(`help metadata and layout in ${lang} on mobile and desktop`, async ({ page }) => {
    await page.addInitScript((locale) => localStorage.setItem('sc.lang', locale), lang);
    await page.goto('/help/delivery');
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(lang === 'km' ? 'ការដឹកជញ្ជូន និងការមកយក' : 'Delivery and pickup');
    for (const selector of ['title', 'meta[name="description"]', 'meta[property="og:title"]', 'meta[property="og:image"]', 'link[rel="canonical"]']) {
      await expect(page.locator('head ' + selector)).toHaveCount(1);
    }
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', await page.title());
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', page.url());
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}
