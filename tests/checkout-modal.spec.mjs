import { expect, test } from '@playwright/test';
import { acceptStart, mockCheckout, paymentSession } from './checkout.fixture.mjs';

test('a late reply from a closed checkout never reaches the new one', async ({ page }) => {
  let release;
  const late = new Promise(resolve => { release = resolve; });
  const requests = await mockCheckout(page, async (_path, body) => {
    if (body.plan === 'plus') await late;
    return { json: paymentSession(body.plan) };
  });
  await page.goto('/premium.html');
  await page.locator('[data-billing-plan="plus"]').click();
  await acceptStart(page);
  await expect.poll(() => requests.length).toBe(1);
  await page.locator('#vozenBillingClose').click();
  await page.locator('[data-billing-plan="premium"]').click();
  await acceptStart(page);
  await expect(page.locator('#vozenEmbeddedCheckout iframe')).toBeVisible();

  const lateReply = page.waitForResponse(response =>
    response.request().method() === 'POST' && response.request().postDataJSON()?.plan === 'plus');
  release();
  await (await lateReply).finished();
  await expect(page.locator('#vozenEmbeddedCheckout iframe')).toHaveCount(1);
  await expect(page.locator('#vozenBillingRetry')).toHaveCount(0);
  expect(await page.evaluate(() => window.checkoutForms)).toEqual(['cs_premium']);
});

test('clicking outside does not close the payment step', async ({ page }) => {
  await mockCheckout(page, (_path, body) => ({ json: paymentSession(body.plan) }));
  await page.goto('/premium.html');
  await page.locator('[data-billing-plan="plus"]').click();
  await acceptStart(page);
  await expect(page.locator('#vozenEmbeddedCheckout iframe')).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(page.locator('#vozenEmbeddedCheckout iframe')).toBeVisible();
  await page.locator('#vozenBillingClose').click();
  await expect(page.locator('#vozenBillingModal')).toHaveCount(0);
});

test('after sign-in the page and the window show the choice that was saved', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('vozen.billingIntent',
    JSON.stringify({ plan: 'premium', interval: 'yearly', seats: 5 })));
  const requests = await mockCheckout(page, (_path, body) => ({ json: paymentSession(body.plan) }));
  await page.goto('/premium.html');
  // The box is asked again: signing in does not keep it.
  await expect(page.locator('#vozenBillingAccept')).not.toBeChecked();
  expect(requests).toEqual([]);
  await acceptStart(page);
  await expect(page.locator('#vozenEmbeddedCheckout iframe')).toBeVisible();
  expect(requests[0].body).toEqual({ plan: 'max', interval: 'yearly', locale: 'en', start_consent: { accepted: true, version: '2026-12-23' } });
  const head = page.locator('#vozenBillingModal header');
  await expect(head.locator('.billing-modal__offer')).toHaveText('€70.99 / year · 5 servers');
  await expect(head).toContainText('Renews automatically. Cancel any time in your account.');

  await page.locator('#vozenBillingClose').click();
  for (const [choice, pressed] of [
    ['[data-bill="year"]', 'true'], ['[data-bill="month"]', 'false'], ['[data-seats="5"]', 'true'], ['[data-seats="2"]', 'false'],
  ]) await expect(page.locator(choice)).toHaveAttribute('aria-pressed', pressed);
  await expect(page.locator('#proCard .amt--y.amt--s5')).toBeVisible();
  await expect(page.locator('#proCard .amt--m.amt--s2')).toBeHidden();
  await expect(page.locator('#billingNote')).toHaveText('Showing full yearly totals.');
});
