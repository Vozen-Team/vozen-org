import { expect, test } from '@playwright/test';

const english = {
  daily: /per person per UTC day/, manage: 'Manage Server', consent: 'consent', minutes: /60.minutes?/,
  plus: 'for your account', faq: 'personal Plus or Premium on the server',
};
const portuguese = {
  daily: /por pessoa por dia UTC/, manage: 'Gerir Servidor', consent: 'consentimento', minutes: '60 minutos',
  plus: 'para a tua conta', faq: 'Plus pessoal ou Premium no servidor',
};
const french = {
  daily: /par personne et par jour UTC/, manage: 'Gérer le serveur', consent: 'consentement', minutes: '60 minutes',
  plus: 'pour votre compte', faq: 'Plus personnel ou Premium sur le serveur',
};

for (const [route, copy] of [
  ['/premium.html', english],
  ['/tts/', english],
  ['/tts.html', english],
  ['/pt/tts/', portuguese],
  ['/fr/tts/', french],
]) {
  test(route + ' shows transcription entitlement in the static comparison', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      await context.route('**/*', route => route.request().url().startsWith(baseURL) ? route.continue() : route.abort());
      const page = await context.newPage();
      const response = await page.goto(baseURL + route);
      expect(response.status()).toBe(200);
      const table = page.locator('[data-i18n="price.liveTranscriptionDaily"], [data-i18n="premium.preview.tableTranscription"]').locator('..');
      await expect(table.locator('td')).toHaveText([route === '/premium.html' ? '—Not included' : '—', '60 min', '30 min']);
      await expect(table.locator('th')).toHaveText(copy.daily);
      const personal = page.locator('[data-i18n="price.pronunciationPersonal"], [data-i18n="premium.preview.tablePronPersonal"]').locator('..');
      const server = page.locator('[data-i18n="price.pronunciationServer"], [data-i18n="premium.preview.tablePronServer"]').locator('..');
      await expect(personal.locator('td')).toHaveText(['3', '50', '50']);
      await expect(server.locator('td')).toHaveText(['3', '3', '50']);
      const note = page.locator('[data-i18n="price.liveTranscriptionRequirements"], #liveTranscriptionPlanNote');
      await expect(note).toContainText(copy.manage);
      await expect(note).toContainText(copy.consent);
      await expect(note).toContainText(copy.minutes);
      const plus = page.locator('.price-card--plus [data-i18n="price.liveTranscriptionPlus"], .price-card--plus [data-i18n="premium.preview.plusTranscription"]');
      await expect(plus).toContainText(copy.plus);
      if (route.endsWith('/tts/')) {
        await expect(page.locator('#qa-3')).toContainText(copy.faq);
      }
    } finally {
      await context.close();
    }
  });
}

test('published command wording preserves who can start, stop and revoke', async ({ page }) => {
  await page.goto('/commands/');
  const card = page.locator('.command-row').filter({
    has: page.getByText('/transcribe', { exact: true }),
  });
  const usage = card.locator('.command-row__usage');
  await expect(usage).toContainText('Start requires Manage Server and personal Plus or server Premium');
  await expect(usage).toContainText('Stop requires Manage Server');
  await expect(usage).toContainText('Anyone can revoke their own consent');
  await expect(card.locator('samp')).toHaveText([
    '/transcribe start [language]', '/transcribe stop', '/transcribe revoke',
  ]);
  await page.locator('#langBtn').click();
  await page.locator('#langPanel [data-lang="pt"]').click();
  await expect(usage).toContainText('Iniciar exige Gerir Servidor e Plus pessoal ou Premium no servidor');
  await expect(usage).toContainText('Parar exige Gerir Servidor');
  await expect(usage).toContainText('retirar o próprio consentimento');
});


for (const [route, localized] of [['/tts/', false], ['/tts.html', false], ['/pt/tts/', true]]) {
  test(route + ' explains voice benefits for free, Plus and Premium', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    try {
      await context.route('**/*', route => route.request().url().startsWith(baseURL) ? route.continue() : route.abort());
      const page = await context.newPage();
      const response = await page.goto(baseURL + route);
      expect(response.status()).toBe(200);
      const effects = page.locator('[data-i18n="feat.7.d"]');
      const plans = page.locator('[data-i18n="feat.8.d"]');
      await expect(effects).toHaveText(localized
        ? 'Robô e Eco são grátis. Os oito efeitos estão disponíveis com Plus pessoal ou Premium no servidor.'
        : 'Robot and Echo are free. All eight effects are available with personal Plus or server Premium.');
      await expect(plans).toContainText(localized ? 'Kokoro na tua conta' : 'Kokoro for your account');
      await expect(plans).toContainText(localized ? 'membros dos servidores selecionados' : 'members of selected servers');
      await expect(page.getByRole('button', { name: 'Kokoro · Plus / Premium' })).toBeVisible();
    } finally {
      await context.close();
    }
  });
}

test('command access tags distinguish paid features from mixed access', async ({ browser, baseURL }) => {
  const statics = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await statics.newPage();
    await page.goto(baseURL + '/commands/');
    for (const [product, command, tag, access] of [
      ['tts', '/rizz <language> <engine>', 'Plus / Premium', 'Needs personal Plus or server Premium'],
      ['tts', '/transcribe', 'Varies by action', 'Anyone can revoke their own consent'],
      ['music', '/skip', 'Varies by action', 'Eligible Free listeners'],
    ]) {
      const row = page.locator('#catalogue-' + product + ' .command-row').filter({
        has: page.getByText(command, { exact: true }),
      });
      await expect(row.locator('.command-tag')).toHaveText(tag);
      await expect(row.locator('.command-row__usage')).toContainText(access);
      await expect(row.locator('.command-tag')).toHaveAttribute('title', new RegExp(access));
    }
  } finally {
    await statics.close();
  }
});

test('Portuguese command metadata gives access rules after switching products', async ({ page }) => {
  await page.goto('/commands/');
  await page.locator('#langBtn').click();
  await page.locator('#langPanel [data-lang="pt"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-vozen-locale', 'pt');
  const command = (name) => page.locator('#commandGroups .command-row').filter({
    has: page.getByText(name, { exact: true }),
  });
  const transcribe = command('/transcribe');
  await expect(transcribe.locator('.command-tag')).toHaveText('Depende da ação');
  await expect(transcribe.locator('.command-row__usage')).toContainText('Qualquer pessoa pode retirar o próprio consentimento');
  await page.locator('[data-command-product="music"]').click();
  const skip = command('/skip');
  await expect(skip.locator('.command-tag')).toHaveText('Depende da ação');
  await expect(skip.locator('.command-row__usage')).toContainText('Ouvintes Free elegíveis');
});
