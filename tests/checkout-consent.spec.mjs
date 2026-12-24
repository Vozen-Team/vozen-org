import { expect, test } from '@playwright/test';
import { mockCheckout, paymentSession } from './checkout.fixture.mjs';

async function openConsent(page, language) {
  await page.addInitScript(code => sessionStorage.setItem('vozen.visitLang', code), language);
  await page.goto('/premium.html');
  await page.locator('[data-billing-plan="plus"]').click();
}

for (const [language, label, message] of [
  ['en', 'Start my plan now. I understand that once I use it I lose the 14-day right to cancel and get my money back.',
    'Tick the box above to continue to checkout.'],
  ['pt', 'Quero que o meu plano comece já. Compreendo que, assim que o usar, perco o direito de cancelar no prazo de 14 dias e receber o dinheiro de volta.',
    'Assinala a caixa acima para continuares para o pagamento.'],
]) {
  test(`payment waits for the box and says so (${language})`, async ({ page }) => {
    const requests = await mockCheckout(page, (_path, body) => ({ json: paymentSession(body.plan) }));
    await openConsent(page, language);
    const box = page.getByRole('checkbox', { name: label, exact: true });
    const next = page.locator('#vozenBillingConsent button');
    await expect(box).not.toBeChecked();
    await expect(page.locator('#vozenBillingConsent').getByRole('link')).toHaveAttribute('href', '/terms');
    await expect(page.getByRole('alert').filter({ hasText: message })).toHaveCount(0);

    await next.click();
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
    await expect(box).toBeFocused();
    await expect(box).toHaveAccessibleDescription(message);
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#vozenBillingPayment')).toBeHidden();
    expect(requests).toEqual([]);

    await page.keyboard.press('Space');
    await expect(box).toBeChecked();
    await expect(page.locator('#vozenBillingConsentError')).toBeEmpty();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#vozenEmbeddedCheckout iframe')).toBeVisible();
    expect(requests).toEqual([{
      path: '/api/billing/checkout/elements',
      body: { plan: 'plus', interval: 'monthly', locale: language, start_consent: { accepted: true, version: '2026-12-23' } },
    }]);
  });
}

test('the box fits a 320 px screen in every language and follows the reading direction', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockCheckout(page, () => ({ status: 500, json: {} }));
  for (const language of ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    await openConsent(page, language);
    await page.locator('#vozenBillingConsent button').click();
    await expect(page.locator('#vozenBillingConsentError')).not.toBeEmpty();
    const layout = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const dialog = document.querySelector('.billing-modal__dialog');
      return {
        language: document.documentElement.dataset.vozenLocale, direction: getComputedStyle(dialog).direction,
        overflow: dialog.scrollWidth - dialog.clientWidth,
        inside: ['#vozenBillingAccept', '#vozenBillingConsent label', '#vozenBillingConsentError', '#vozenBillingConsent button']
          .every(selector => rect(selector).left >= 0 && rect(selector).right <= 320 && rect(selector).bottom <= 568),
        boxFirst: rect('#vozenBillingAccept').left < rect('#vozenBillingConsent label').left,
      };
    });
    expect(layout, language).toEqual({ language, overflow: 0, inside: true, direction: language === 'ar' ? 'rtl' : 'ltr', boxFirst: language !== 'ar' });
  }
});
