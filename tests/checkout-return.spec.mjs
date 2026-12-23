import { expect, test } from '@playwright/test';
import { mockCheckout } from './checkout.fixture.mjs';

const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization' };

test('returning from the Stripe page confirms the payment and shows the plan once it is active', async ({ page }) => {
  await mockCheckout(page, () => ({ json: { status: 'complete', paymentStatus: 'paid' } }));
  let paidPlan = false;
  await page.route('https://api.vozen.org/api/me/premium', route => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers })
    : route.fulfill({ headers, json: {
      user: { id: '323456789012345678', username: 'QA' },
      plus: { active: false },
      pass: paidPlan ? { active: true, used: 0, seats: 2, servers: [] } : { active: false, servers: [] },
    } }));
  await page.goto('/account/?checkout=return&session_id=cs_test_x');

  await expect(page.locator('#vozenBillingTitle')).toHaveText('Your plan');
  await expect(page.locator('#vozenBillingDoneText')).toHaveText('Payment received. Your plan is being activated.');
  await expect(page.locator('#vozenBillingDone a')).toHaveCount(0);
  await expect(page).toHaveURL(/\/account\/$/);
  await page.locator('#vozenBillingDoneClose').click();
  const premium = page.locator('.ppanel__plan--premium');
  await expect(premium).toHaveClass(/is-off/);

  paidPlan = true;
  await expect(premium).toHaveClass(/is-on/, { timeout: 12_000 });
});

test('old links to the plans on the home page open the plans', async ({ page }) => {
  for (const home of ['/', '/pt/']) {
    await page.goto(`${home}#premium`);
    await expect(page).toHaveURL(/\/premium#plans$/);
    await expect(page.locator('#plans')).toBeInViewport();
  }
});
