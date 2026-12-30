import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, devices } from '@playwright/test';

// Only the main push job selects production. Local checks default to Vite preview.
const production = process.argv.includes('--production');
const firstVisitOnly = process.argv.includes('--first-visit-only');
const baseURL = production ? 'https://sport-castle.vercel.app' : 'http://localhost:4173';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  if (production || firstVisitOnly) {
    await checkFirstVisits().catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
  }
  if (!firstVisitOnly) await checkTrackingAndCheckout();
} finally {
  await browser.close();
}

async function checkFirstVisits() {
  const failures = [];
  for (const [device, profile] of [
    ['mobile', { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }],
    ['desktop', { viewport: { width: 1440, height: 900 } }],
  ]) {
    const context = await browser.newContext({ ...profile, baseURL, reducedMotion: 'reduce' });
    try {
      const page = await context.newPage();
      // Preserve the first attempt even when a later page would have a warmed API.
      for (const check of [checkHomeCatalog, checkTrackingSkeleton]) {
        try {
          await check(page, device);
        } catch (error) {
          failures.push(new Error(device + ' ' + check.name, { cause: error }));
        }
      }
    } finally {
      await context.close();
    }
  }
  if (failures.length) throw new AggregateError(failures, 'First-visit storefront checks failed');
}

async function checkHomeCatalog(page, device) {
  const statuses = [];
  const observeCatalog = (response) => {
    if (new URL(response.url()).pathname === '/v1/catalog/home') statuses.push(response.status());
  };
  page.on('response', observeCatalog);
  try {
    const start = performance.now();
    const home = await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.equal(home?.status(), 200);
    const first = page.locator('main [aria-labelledby="catalog-preview"] a, main article a').first();
    await first.waitFor({ timeout: 15000 });
    const visible = Math.round(performance.now() - start);
    console.log(`::${visible < 5000 ? 'notice' : 'warning'}::First ${device} product link visible in ${visible}ms`);

    await page.locator('main article a').first().waitFor({ timeout: 75000 });
    const elapsed = Math.round(performance.now() - start);
    console.log(`::${elapsed < 5000 ? 'notice' : 'warning'}::Live ${device} product visible without interaction in ${elapsed}ms`);
  } finally {
    page.off('response', observeCatalog);
    console.log(`::notice::${device} homepage catalog HTTP statuses: ${statuses.join(', ') || 'none'}`);
  }
}

async function checkTrackingSkeleton(page, device) {
  // Hold only the route bundle. Chromium subsequently downloads the actual bundle.
  const bundle = '**/assets/TrackPage-*.js';
  let releaseBundle;
  const pending = new Promise((resolve) => { releaseBundle = resolve; });
  const holdBundle = async (route) => {
    await pending;
    await route.continue();
  };
  await page.route(bundle, holdBundle);
  const skeleton = page.locator('main [aria-busy="true"] .skeleton:visible').first();
  try {
    const response = await page.goto('/track', { waitUntil: 'commit', timeout: 30000 });
    assert.equal(response?.status(), 200);
    await skeleton.waitFor({ timeout: 10000 });
    assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
  } finally {
    releaseBundle();
    // Let in-flight handlers continue before removing the interception.
    await page.unrouteAll({ behavior: 'wait' });
  }
  await page.getByRole('button', { name: /^(Find order|ស្វែងរកការបញ្ជាទិញ)$/i }).waitFor({ timeout: 15000 });
  await skeleton.waitFor({ state: 'hidden' });
  console.log(`::notice::${device} tracking skeleton displayed, fit the viewport, and cleared`);
}

async function checkTrackingAndCheckout() {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    try {
      const page = await context.newPage();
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
}
