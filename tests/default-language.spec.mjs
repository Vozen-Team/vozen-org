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
  expect(await page.evaluate(() => localStorage.getItem('vozen.lang'))).toBe('en');
  await context.close();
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

test('localized routes keep their own language on a new visit', async ({ page }) => {
  await page.goto('/pt/');
  await expect(page.locator('html')).toHaveAttribute('data-vozen-locale', 'pt');
  expect(await page.evaluate(() => localStorage.getItem('vozen.lang'))).toBe('pt');
});
