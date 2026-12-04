import { test, expect } from '@playwright/test';

test('public copy and navigation work with JavaScript disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const route of ['/', '/tts/', '/pt/tts/', '/helper/', '/fr/helper/', '/commands/', ]) {
    await page.goto(baseURL + route);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('.vozen-global-nav, .docs-ecosystem-nav, .guide-nav')).toHaveCount(1);
    await expect(page.locator('header nav a[href*="tts/"]').first()).toHaveAttribute('href', /tts\//);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https:\/\/vozen.org\//);
  }
  await page.goto(baseURL + '/commands/');
  await expect(page.locator('#catalogue-tts')).toContainText('/setup');
  await expect(page.locator('#catalogue-helper')).toContainText('/ticket-panel');
  await expect(page.locator('#catalogue-music')).toContainText('/play');
  await page.goto(baseURL + '/tts/');
  await expect(page.locator('#faq-list .qa__a').first()).toBeVisible();
  await context.close();
});

test('prerendered content still supports command filtering and a single header', async ({ page }) => {
  await page.goto('/commands/');
  await expect(page.locator('.vozen-global-nav')).toHaveCount(1);
  await page.locator('[data-command-product="helper"]').click();
  await page.locator('#commandSearch').fill('ticket-panel');
  await expect(page.locator('.command-row')).toHaveCount(1);
  await expect(page.locator('.command-row')).toContainText('/ticket-panel');
});

test('TTS detection examples use the registered boolean option in all locales', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    const routes = ['/tts/', '/tts.html', ...['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'].map(locale => '/' + locale + '/tts/')];
    for (const route of routes) {
      await page.goto(baseURL + route);
      await expect(page.locator('[data-i18n="feat.3.d"]')).toContainText('/voice detection active:true');
      expect(await page.content()).not.toContain('/voice detection on');
    }
  } finally {
    await context.close();
  }
});

test('Portuguese TTS copy keeps the exact command when the language bundle loads', async ({ page }) => {
  await page.goto('/pt/tts/');
  await page.waitForFunction(() => window.VOZEN_I18N?.pt?.['feat.3.d']);
  await expect(page.locator('[data-i18n="feat.3.d"]')).toContainText('/voice detection active:true');
});
