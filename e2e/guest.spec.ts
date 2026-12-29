import { expect, test, type Page } from '@playwright/test';
import { approvePayment, latestTranId, nav, signIn, sql, testPhone } from './helpers';

async function placeGuestOrder(page: Page, phone: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Football Boots' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Football Boots' })).toBeVisible();

  // Filter by a brand on the phone sheet; the URL keeps it.
  await page.getByRole('button', { name: 'Filter' }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  // Filters apply through the URL, so the box ticks after the navigation: click, then assert.
  await sheet.getByRole('checkbox', { name: /Adidas/ }).click();
  await expect(page).toHaveURL(/brand=adidas/);
  await expect(sheet.getByRole('checkbox', { name: /Adidas/ })).toBeChecked();
  await sheet.getByRole('button', { name: /^Show \d+ items$/ }).click();

  await page.locator('main article a').first().click();
  await expect(page).toHaveURL(/\/p\//);
  const sizes = page.getByRole('radiogroup', { name: 'Size' });
  await sizes.locator('input:not([disabled])').first().check({ force: true });
  await page.getByRole('button', { name: 'Add to bag' }).last().click();
  await expect(page.getByText('Added to bag')).toBeVisible();

  await page.getByRole('link', { name: /^Bag, 1 items$/ }).click();
  await page.getByRole('dialog', { name: 'Your bag' }).getByRole('link', { name: 'Check out' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Checkout' })).toBeVisible();

  // On a phone the submit action is far below the first missing field.
  await page.getByRole('button', { name: 'Place order' }).click();
  const name = page.getByLabel('Full name');
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription('Enter your name.');
  await name.fill('E2E Guest');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Phone number').fill(phone);
  await page.getByLabel('Province or city').selectOption({ label: 'Phnom Penh' });
  const district = page.getByLabel('District');
  await expect(district.locator('option')).not.toHaveCount(1);
  await district.selectOption({ index: 1 });
  const commune = page.getByLabel('Commune');
  await expect(commune.locator('option')).not.toHaveCount(1);
  await commune.selectOption({ index: 1 });
  await page.getByLabel('Street, house and floor').fill('St 51, house 12');
  await page.getByRole('radio', { name: /Phnom Penh rider/ }).check();
  await page.getByRole('radio', { name: /^KHQR/ }).check({ force: true });
  await page.getByRole('checkbox', { name: /I agree to the terms/ }).check();
  await page.getByRole('button', { name: 'Place order' }).click();

}

test('a guest finds boots, pays with KHQR and tracks the order', async ({ page, request }) => {
  const phone = testPhone();
  await placeGuestOrder(page, phone);
  await expect(page).toHaveURL(/\/pay\/SC-/);
  const number = page.url().split('/pay/')[1]!;
  await expect(page.getByRole('img', { name: `KHQR code for order ${number}` })).toBeVisible();

  await approvePayment(request, await latestTranId(number));
  await expect(page).toHaveURL(new RegExp(`/order/${number}$`), { timeout: 15_000 });
  await expect(page.getByText('Thank you. Your order is confirmed.')).toBeVisible();

  await page.goto('/track');
  await page.getByLabel('Order number').fill(number);
  await page.getByLabel('Phone number used for the order').fill(phone);
  await page.getByRole('button', { name: 'Find order' }).click();
  await expect(page.getByText('Confirmed').first()).toBeVisible();
});

test('recovers a guest order after sign-in when the committed response is lost', async ({ page }) => {
  let placedNumber: string | undefined;
  let submissions = 0;
  await page.route('**/v1/orders', async route => {
    submissions++;
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    placedNumber = (await response.json()).order.number;
    await route.abort();
  });
  await placeGuestOrder(page, testPhone());
  await expect.poll(() => placedNumber).toBeTruthy();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('sc.pendingCheckout'))).toBeTruthy();
  const session = page.waitForResponse(response => response.url().endsWith('/v1/auth/session') && response.ok());
  await signIn(page, testPhone(), '/');
  await session;
  await expect.poll(async () => (await page.context().cookies()).map(cookie => cookie.name)).toContain('sc_checkout_guest');
  await nav(page, '/checkout');
  await expect(page).toHaveURL('/order/' + placedNumber);
  expect(submissions).toBe(1);
  expect(await sql('select number from orders where number = $1', [placedNumber])).toHaveLength(1);
  expect(await page.evaluate(() => sessionStorage.getItem('sc.pendingCheckout'))).toBeNull();
});
