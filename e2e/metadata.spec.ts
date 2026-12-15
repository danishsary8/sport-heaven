import { expect, test } from '@playwright/test';

for (const lang of ['en', 'km']) {
  test(`help metadata and layout in ${lang} on mobile and desktop`, async ({ page }) => {
    await page.addInitScript((locale) => localStorage.setItem('sc.lang', locale), lang);
    await page.goto('/help/delivery');
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(lang === 'km' ? 'ការដឹកជញ្ជូន និងការមកយកនៅហាង' : 'Delivery and pickup');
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

test('Khmer help pages fit narrow phones and retain legal draft notices', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sc.lang', 'km'));
  await page.setViewportSize({ width: 320, height: 780 });
  for (const id of ['size-guide', 'privacy', 'terms', 'returns', 'about', 'contact']) {
    await page.goto('/help/' + id);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/\p{Script=Khmer}/u);
    if (id === 'privacy' || id === 'terms') {
      await expect(page.getByText(/សេចក្តីព្រាង/)).toBeVisible();
    }
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
