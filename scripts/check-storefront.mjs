import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';

// Only the main push job selects production. Local checks default to Vite preview.
const production = process.argv[2] === '--production';
const baseURL = production ? 'https://sport-castle.vercel.app' : 'http://localhost:4173';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    try {
      const page = await context.newPage();
      const start = performance.now();
      if (production) {
        const home = await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 30000 });
        assert.equal(home?.status(), 200);
        // Measure the first browsable card and the live catalog independently.
        const first = page.locator('main [aria-labelledby="catalog-preview"] a, main article a').first();
        await first.waitFor({ timeout: 75000 });
        const visible = Math.round(performance.now() - start);
        console.log(`::${visible < 5000 ? 'notice' : 'warning'}::First mobile product link visible in ${visible}ms on attempt ${attempt}`);
        await page.locator('main article a').first().waitFor({ timeout: 75000 });
        const elapsed = Math.round(performance.now() - start);
        console.log(`::${elapsed < 5000 ? 'notice' : 'warning'}::Live mobile product visible without interaction in ${elapsed}ms on attempt ${attempt}`);
      }
      const trackStart = performance.now();
      const response = await page.goto('/track', { waitUntil: 'domcontentloaded', timeout: 30000 });
      assert.equal(response?.status(), 200);
      assert.equal(new URL(page.url()).origin, baseURL);
      await page.getByRole('button', { name: /^(Find order|ស្វែងរកការបញ្ជាទិញ)$/i }).waitFor({ timeout: 15000 });
      console.log('Tracking form visible in %d ms', Math.round(performance.now() - trackStart));

      // Exercise the Vercel rewrite without looking up a customer or placing an order.
      const requestStart = performance.now();
      const policy = await context.request.get('/v1/checkout/policy', { timeout: 45000, maxRedirects: 0 });
      assert.equal(policy.status(), 200);
      const data = await policy.json();
      assert.equal(typeof data.pickupOnly, 'boolean');
      assert.ok(Number.isInteger(data.refundDays));
      console.log('Checkout policy received in %d ms', Math.round(performance.now() - requestStart));
      break;
    } catch (error) {
      if (!production || attempt === 3) throw error;
      console.warn('::warning::Storefront check failed on attempt ' + attempt);
      await delay(10000);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
