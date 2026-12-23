import { expect, test } from '@playwright/test';

// A language saved by an earlier visit must not carry into a new visit: vozen.org starts in English.
test('a new visit starts in English even when an earlier visit saved Portuguese', async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('vozen.lang', 'pt');
    }
  });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-vozen-locale', 'en');
  await expect(page.locator('#langBtnName')).toHaveText('English');
  // The saved choice belongs to the Helper panel and the dashboards, so the visit leaves it alone.
  expect(await page.evaluate(() => localStorage.getItem('vozen.lang'))).toBe('pt');
  await context.close();
});

test('Premium starts in English and follows the visit even when an earlier visit saved Portuguese', async ({ browser }) => {
  for (const visited of [[], ['/']]) {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('vozen.lang', 'pt');
      }
    });
    const page = await context.newPage();
    for (const path of [...visited, '/premium', '/tts/']) {
      await page.goto(path);
      await expect(page.locator('html'), path).toHaveAttribute('data-vozen-locale', 'en');
      await expect(page.locator('#langBtnName'), path).toHaveText('English');
    }
    expect(await page.evaluate(() => localStorage.getItem('vozen.lang'))).toBe('pt');
    await context.close();
  }
});

test('going back to English on Premium also changes the menu and the footer', async ({ page }) => {
  await page.goto('/premium');
  const status = page.locator('header [data-i18n="ecosystem.status"]');
  const report = page.locator('footer [data-i18n="foot.report"]');
  for (const [locale, menu, footer] of [['fr', 'État', 'Signaler un contenu'], ['en', 'Status', 'Report content']]) {
    await page.locator('#langBtn').click();
    await page.locator(`.lang__opt[data-lang="${locale}"]`).click();
    await expect(status).toHaveText(menu);
    await expect(report).toHaveText(footer);
  }
});

test('a language picked on Premium is kept on the product pages', async ({ page }) => {
  await page.goto('/premium');
  await page.locator('#langBtn').click();
  await page.locator('.lang__opt[data-lang="fr"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.goto('/tts/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('#langBtnName')).toHaveText('Français');
  await page.goto('/privacy');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
});

test('a language picked during the visit is kept while browsing that tab', async ({ page }) => {
  await page.goto('/');
  await page.locator('#langBtn').click();
  await page.locator('.lang__opt[data-lang="pt"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-vozen-locale', 'pt');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-vozen-locale', 'pt');
  await page.goto('/privacy');
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
});

test('the English legal text stays left to right in Arabic', async ({ page }) => {
  await page.goto('/premium');
  await page.locator('#langBtn').click();
  await page.locator('.lang__opt[data-lang="ar"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  for (const path of ['/terms', '/privacy', '/report', '/giveaway-rules']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const body = page.locator('.legal__body');
    await expect(body).toHaveAttribute('lang', 'en');
    await expect(body).toHaveCSS('direction', 'ltr');
    await expect(page.locator('main.legal h1')).toHaveCSS('direction', 'rtl');
  }
});

test('localized routes keep their own language on a new visit', async ({ page }) => {
  await page.goto('/pt/');
  await expect(page.locator('html')).toHaveAttribute('data-vozen-locale', 'pt');
  expect(await page.evaluate(() => localStorage.getItem('vozen.lang'))).toBe('pt');
});
