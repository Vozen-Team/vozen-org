import { expect, test } from '@playwright/test';

async function chooseLanguage(page, language) {
  await page.locator('#langBtn').click();
  await page.locator('#langPanel [data-lang="' + language + '"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-vozen-locale', language);
}

for (const width of [390, 768, 1280]) {
  test('Premium comparison is readable in Portuguese at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const unsafeRequests = [];
    const localErrors = [];
    page.on('pageerror', error => localErrors.push(error.message));
    await page.route('**/*', route => {
      const request = route.request();
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
        unsafeRequests.push(request.method());
        return route.abort();
      }
      return route.continue();
    });

    await page.goto('/premium.html');
    await expect(page.getByRole('heading', { name: 'Three bots. One subscription.' })).toBeVisible();
    await page.getByRole('button', { name: 'Yearly' }).press('Enter');
    await page.getByRole('button', { name: '5 servers' }).press('Enter');
    await expect(page.locator('#billingNote')).toHaveText('Showing full yearly totals.');

    await chooseLanguage(page, 'pt');
    await expect(page.getByRole('heading', { name: 'Três bots. Uma subscrição.' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Período de faturação' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Anual' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: '5 servidores' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#proCard .amt--y.amt--s5')).toBeVisible();
    await expect(page.locator('#proCard .amt--y.amt--s5')).toHaveText('€70.99');
    await expect(page.locator('#billingNote')).toHaveText('A mostrar o total anual.');
    await page.getByRole('button', { name: 'Mensal' }).press('Enter');
    await expect(page.locator('#billingNote')).toHaveText('A mostrar preços mensais.');
    await expect(page.getByRole('button', { name: '5 servidores' })).toHaveAttribute('aria-pressed', 'true');

    for (const plan of ['plus', 'premium']) {
      const button = page.locator('[data-billing-plan="' + plan + '"]');
      await expect(button).toHaveText('Continuar para o pagamento');
      await expect(button).toBeEnabled();
      await button.click();
      await expect(page.locator('#vozenBillingLogin')).toBeVisible();
      await page.locator('#vozenBillingClose').click();
      await expect(button).toBeEnabled();
    }

    await page.locator('.premium-comparison summary').click();
    const table = page.getByRole('table', { name: 'Funcionalidades do Vozen por plano' });
    await expect(table).toBeVisible();
    await expect(table.getByRole('rowheader', { name: 'Leitor partilhado (/panel)' }).locator('code')).toHaveText('/panel');
    await expect(table.getByRole('rowheader', { name: 'My Station (estação personalizada do servidor)' })).toBeVisible();
    const transcription = table.getByRole('row', { name: /Transcri\u00e7\u00e3o de voz em direto por pessoa por dia UTC/ });
    await expect(transcription.getByRole('cell')).toHaveText(['—Não incluído', '60 min', '30 min']);
    await expect(page.locator('#liveTranscriptionPlanNote')).toContainText('Gerir Servidor');
    await expect(page.locator('#liveTranscriptionPlanNote')).toContainText('consentimento');
    await expect(page.locator('#liveTranscriptionPlanNote')).toContainText('vale o limite pessoal de 60 minutos');
    const station = table.getByRole('row', { name: /My Station/ });
    await expect(station.getByRole('cell').last()).toContainText('Incluído');
    await expect(station.getByRole('cell').first()).toContainText('Não incluído');

    await chooseLanguage(page, 'fr');
    await expect(page.getByRole('button', { name: '5 serveurs' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#billingNote')).toHaveText('Prix mensuels affichés.');
    await expect(page.getByText('Comparer Free, Plus et Premium', { exact: true })).toBeVisible();
    await chooseLanguage(page, 'en');
    await expect(page.getByRole('button', { name: 'Monthly' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('rowheader', { name: 'Shared player (/panel)' }).locator('code')).toHaveText('/panel');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(unsafeRequests).toEqual([]);
    expect(localErrors).toEqual([]);
  });
}

for (const [language, direction] of [['ar', 'rtl'], ['en', 'ltr']]) {
  test('The billing period highlight covers the selected period in ' + language, async ({ page }) => {
    await page.goto('/premium.html');
    if (language !== 'en') await chooseLanguage(page, language);
    await expect(page.locator('html')).toHaveAttribute('dir', direction);
    // Distance between the highlight and the selected button; it slides into place.
    const distance = () => page.locator('.bill-toggle').evaluate(group => {
      const highlight = getComputedStyle(group, '::before');
      const box = group.getBoundingClientRect();
      // The page is zoomed: computed styles are in unzoomed pixels, rectangles are not.
      const zoom = box.width / group.offsetWidth;
      const left = box.left + zoom * (group.clientLeft
        + parseFloat(highlight.left) + new DOMMatrix(highlight.transform).m41);
      return Math.round(Math.abs(left - group.querySelector('.is-active').getBoundingClientRect().left));
    });
    for (const period of ['year', 'month']) {
      await page.locator('[data-bill="' + period + '"]').click();
      await expect(page.locator('[data-bill="' + period + '"]')).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(distance).toBeLessThanOrEqual(1);
    }
  });
}
