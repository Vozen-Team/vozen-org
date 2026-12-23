import { expect, test } from '@playwright/test';
import { acceptStart, mockCheckout, paymentSession } from './checkout.fixture.mjs';

test('the payment form can be reached and left with the keyboard', async ({ page }) => {
  await mockCheckout(page, (_path, body) => ({ json: paymentSession(body.plan) }));
  await page.goto('/premium.html');
  await page.locator('[data-billing-plan="plus"]').click();
  await acceptStart(page);
  const close = page.locator('#vozenBillingClose');
  const card = page.frameLocator('#vozenEmbeddedCheckout iframe').getByLabel('Card number');
  await expect(card).toBeVisible();

  await close.focus();
  await page.keyboard.press('Tab');
  await expect(card).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  // The links of the price summary come before the close button.
  for (const previous of [
    page.locator('#vozenBillingModal header a[href="/privacy"]'),
    page.locator('#vozenBillingModal header a[href="/terms"]'),
    page.locator('#vozenEmbeddedCheckout iframe'),
  ]) {
    await page.keyboard.press('Shift+Tab');
    await expect(previous).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(card).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(close).toBeFocused();
});
