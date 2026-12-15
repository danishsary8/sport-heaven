import { expect, test, type Page } from '@playwright/test';
import { e164, nav, signInAs, sql, testPhone } from './helpers';

const branch = process.env.E2E_PICKUP_PILOT_BRANCH_ID;
test.skip(!branch, 'Requires the single-branch cash pickup configuration');

async function prepareStock() {
  const [variant] = await sql<{ id: string; slug: string; size: string }>(
    `select v.id, p.slug, v.size_label as size from variants v join products p on p.id = v.product_id
     where p.slug = 'adidas-predator-25-elite-fold-over-tongue-fg' and v.size_label = 'EU 39' and v.status = 'active'
     order by p.slug limit 1`,
  );
  expect(variant).toBeDefined();
  await sql(
    `insert into stock (variant_id, branch_id, on_hand, needs_count)
     values ($1, $2, 8, false) on conflict (variant_id, branch_id)
     do update set on_hand = excluded.on_hand, needs_count = false`,
    [variant!.id, branch],
  );
  return variant!;
}

async function stock(variantId: string) {
  const [row] = await sql<{ on_hand: number; reserved: number }>(
    'select on_hand, reserved from stock where variant_id = $1 and branch_id = $2',
    [variantId, branch],
  );
  return row;
}

async function orderState(number: string) {
  const [row] = await sql<{ status: string; payment_status: string; payment_method: string; needs_refund: boolean; total_cents: number; reserved_until: Date | null }>(
    'select status, payment_status, payment_method, needs_refund, total_cents, reserved_until from orders where number = $1',
    [number],
  );
  return row;
}

async function addAndOrder(page: Page, phone: string, variant: Awaited<ReturnType<typeof prepareStock>>, quantity: number, signedIn = false) {
  if (signedIn) await nav(page, `/p/${variant.slug}`);
  else await page.goto(`/p/${variant.slug}`);
  await page.getByRole('radiogroup', { name: 'Size' }).getByRole('radio', { name: variant.size, exact: true }).check({ force: true });
  await page.getByRole('button', { name: 'Add to bag' }).last().click();
  await expect(page.getByRole('link', { name: 'Bag, 1 items' })).toBeVisible();
  if (quantity === 2) {
    await nav(page, '/bag');
    await page.getByRole('button', { name: 'Add one' }).click();
    await expect(page.getByRole('link', { name: 'Bag, 2 items' })).toBeVisible();
  }
  if (signedIn) await nav(page, '/checkout');
  else await page.goto('/checkout');
  await expect(page.getByRole('radio', { name: /Pick up in store/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /^Deliver to me/ })).toHaveCount(0);
  await expect(page.locator('input[name=pickup]')).toHaveCount(1);
  await expect(page.locator('input[name=pickup]')).toBeChecked();
  await expect(page.getByRole('radio', { name: /Cash when you pick up/ })).toBeChecked();
  await expect(page.locator('input[name=payment]')).toHaveCount(1);
  await expect(page.getByRole('checkbox', { name: /Use my store credit/ })).toHaveCount(0);
  await expect(page.getByLabel('Province or city')).toHaveCount(0);
  await page.getByLabel('Full name').fill('Pickup Test');
  await page.getByLabel('Phone number').fill(phone);
  await page.getByRole('checkbox', { name: /I agree to the terms/ }).check();
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/order\/SC-/);
  await expect(page.getByText(/Your items are held for you/)).toBeVisible();
  return page.url().split('/order/')[1]!;
}

test('a counted pickup order is paid at the branch and a partial cash return reconciles', async ({ page, browser }) => {
  const variant = await prepareStock();
  const phone = testPhone();
  await page.goto('/sign-in');
  await page.getByRole('tab', { name: 'Phone' }).click();
  await page.getByLabel('Phone number').fill(phone);
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel('6-digit code').fill('123456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await sql("insert into store_credit_ledger (user_id, delta_cents, reason) select id, 500, 'admin' from users where phone_e164 = $1", [e164(phone)]);

  const number = await addAndOrder(page, phone, variant, 2, true);
  const held = await orderState(number);
  expect(held).toMatchObject({ status: 'awaiting_pickup_payment', payment_status: 'unpaid', payment_method: 'cash_on_pickup' });
  expect(held?.reserved_until).toBeInstanceOf(Date);
  expect(await stock(variant.id)).toEqual({ on_hand: 8, reserved: 2 });

  const staffContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const staff = await staffContext.newPage();
  await signInAs(staff, testPhone('011'), 'staff', branch);
  await nav(staff, `/admin/orders/${number}`);
  await staff.getByRole('button', { name: 'Mark ready for pickup' }).click();
  await expect(staff.getByText('Marked ready for pickup')).toBeVisible();
  await staff.getByRole('button', { name: /^Take cash/ }).click();
  await expect(staff.getByText('Cash recorded')).toBeVisible();
  await expect(staff.getByRole('button', { name: /^Take cash/ })).toHaveCount(0);
  expect(await orderState(number)).toMatchObject({ status: 'completed', payment_status: 'paid', total_cents: held!.total_cents, reserved_until: null });
  expect(await stock(variant.id)).toEqual({ on_hand: 6, reserved: 0 });
  await staffContext.close();

  await nav(page, `/account/orders/${number}`);
  await page.getByRole('link', { name: 'Start a return' }).click();
  await page.locator('input[type=checkbox]').first().check();
  await page.getByLabel('How many?').selectOption('1');
  await page.getByLabel('Why are you returning it?').selectOption('Too small');
  await page.getByRole('radio', { name: /Refund/ }).check();
  await page.getByRole('button', { name: 'Send return request' }).click();
  await expect(page.getByText(/We got your return request/)).toBeVisible();

  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const admin = await adminContext.newPage();
  await signInAs(admin, testPhone('017'), 'admin');
  await nav(admin, '/admin/returns?status=requested');
  const item = admin.getByRole('article', { name: /^Return RMA/ }).filter({ has: admin.getByRole('link', { name: number }) });
  await expect(item.getByText(`Refund of $${(held!.total_cents / 200).toFixed(2)}`)).toBeVisible();
  await item.getByLabel('Restock at').selectOption(branch!);
  await item.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.getByText('Return approved')).toBeVisible();
  expect(await stock(variant.id)).toEqual({ on_hand: 7, reserved: 0 });
  await nav(admin, `/admin/orders/${number}`);
  await expect(admin.getByText('Needs a refund', { exact: true })).toBeVisible();
  await admin.getByRole('button', { name: 'Mark refunded' }).click();
  await admin.getByLabel('Decision note').fill('Returned cash at the pickup counter');
  await admin.getByRole('button', { name: 'Confirm refund' }).click();
  await expect(admin.getByText('Marked refunded')).toBeVisible();
  expect(await orderState(number)).toMatchObject({ status: 'completed', payment_status: 'paid', needs_refund: false });
  const [credit] = await sql<{ balance: number }>("select sum(delta_cents)::int as balance from store_credit_ledger join users on users.id = user_id where phone_e164 = $1", [e164(phone)]);
  expect(credit?.balance).toBe(500);
  await adminContext.close();
});

test('the background job releases a missed pickup without recording payment', async ({ page }) => {
  const variant = await prepareStock();
  const number = await addAndOrder(page, testPhone(), variant, 1);
  expect(await stock(variant.id)).toEqual({ on_hand: 8, reserved: 1 });
  await sql("update orders set reserved_until = now() - interval '1 minute' where number = $1", [number]);
  await expect.poll(async () => (await orderState(number))?.status, { timeout: 70_000, intervals: [1000] }).toBe('expired');
  expect(await orderState(number)).toMatchObject({ payment_status: 'unpaid', needs_refund: false, reserved_until: null });
  expect(await stock(variant.id)).toEqual({ on_hand: 8, reserved: 0 });
  await page.reload();
  await expect(page.getByRole('region', { name: 'Progress' }).getByText('Hold ended', { exact: true })).toBeVisible();
});
