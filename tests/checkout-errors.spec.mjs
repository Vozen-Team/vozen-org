import { expect, test } from '@playwright/test';
import { acceptStart, mockCheckout } from './checkout.fixture.mjs';

async function refusedCheckout(page, plan, status, error) {
  await mockCheckout(page, () => ({ status, json: { error } }));
  await page.goto('/premium.html');
  await page.locator(`[data-billing-plan="${plan}"]`).click();
  await acceptStart(page);
  await expect(page.locator('#vozenEmbeddedCheckout .billing-modal__error')).toBeVisible();
  await expect(page.locator('#vozenBillingHostedFallback')).toHaveCount(0);
  return page.locator('#vozenEmbeddedCheckout');
}

test('an existing subscription leads to Change plan in the account', async ({ page }) => {
  const checkout = await refusedCheckout(page, 'premium', 409, 'subscription_exists');
  await expect(checkout).toContainText('You already have a Vozen Premium subscription.');
  await expect(checkout.getByRole('link', { name: 'Change plan' })).toHaveAttribute('href', '/account/');
  await expect(page.locator('#vozenBillingRetry')).toHaveCount(0);
});

test('too many attempts asks the visitor to wait', async ({ page }) => {
  const checkout = await refusedCheckout(page, 'plus', 429, 'rate_limited');
  await expect(checkout).toContainText('Wait at least 10 minutes. If it still fails, try again tomorrow.');
  await expect(page.locator('#vozenBillingRetry')).toBeVisible();
});

test('paused payments are announced as paused', async ({ page }) => {
  const checkout = await refusedCheckout(page, 'plus', 503, 'payments_disabled');
  await expect(checkout).toContainText('Payments are temporarily disabled.');
  await expect(page.locator('#vozenBillingRetry')).toHaveCount(0);
});
