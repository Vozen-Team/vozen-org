import { test, expect } from '@playwright/test';

const translatedHeadings = {
  '/status': 'Estado do serviço Vozen',
  '/terms': 'Termos de serviço — Vozen',
  '/commands/': 'Comandos',
};

for (const path of ['/', '/tts/', '/helper/', '/music/', '/premium', ...Object.keys(translatedHeadings)]) {
  test(`language changes survive blocked preference writes on ${path}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://api.vozen.org/**', route => route.fulfill({ json: {} }));
    await page.addInitScript(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'vozen.lang') throw new DOMException('Preferences blocked', 'QuotaExceededError');
        return set.call(this, key, value);
      };
    });
    await page.goto(path);
    const shared = ['/music/', '/status', '/terms'].includes(path);
    const button = page.locator(shared ? '[data-vozen-docs-language-button]' : '#langBtn');
    await button.click();
    await page.locator(shared ? '[data-vozen-docs-language-panel] [data-language="pt"]' : '#langPanel [data-lang="pt"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
    await expect(button).toContainText('Português');
    await expect(button).toBeFocused();
    await expect(button.locator('img')).not.toHaveAttribute('loading', 'lazy');
    if (translatedHeadings[path]) await expect(page.locator('main h1')).toHaveText(translatedHeadings[path]);
    if (path === '/helper/') await expect(page.locator('.helper-console__heading .scene-example')).toHaveText('Exemplo');
    expect(errors).toEqual([]);
  });
}

test('the Helper sample label follows the RTL page locale', async ({ page }) => {
  await page.route('https://api.vozen.org/**', route => route.fulfill({ json: {} }));
  await page.goto('/ar/helper/');
  await expect(page.locator('.helper-console__heading .scene-example')).toHaveText('مثال');
});

test('an earlier slow language load cannot overwrite a later choice', async ({ page }) => {
  await page.route('https://api.vozen.org/**', route => route.fulfill({ json: {} }));
  await page.goto('/tts/');
  await page.evaluate(() => {
    const load = window.vozenLoadPublicLocale;
    window.vozenLoadPublicLocale = code => code === 'pt'
      ? new Promise(resolve => { window.finishPortuguese = resolve; })
      : load(code);
  });
  for (const code of ['pt', 'fr']) {
    await page.locator('#langBtn').click();
    await page.locator('#langPanel [data-lang="' + code + '"]').click();
  }
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.evaluate(() => window.finishPortuguese());
  expect(await page.evaluate(() => [document.documentElement.lang, localStorage.getItem('vozen.lang')])).toEqual(['fr', 'fr']);
});

test('the Music language list supports keyboard selection and Escape', async ({ page }) => {
  await page.route('https://api.vozen.org/**', route => route.fulfill({ json: {} }));
  await page.goto('/music/');
  const button = page.locator('[data-vozen-docs-language-button]');
  const panel = page.locator('[data-vozen-docs-language-panel]');
  await button.press('Enter');
  await expect(panel.locator('[data-language="en"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(button).toBeFocused();
  await expect(button).toContainText('Português');
  await button.press('ArrowDown');
  await expect(panel.locator('[data-language="pt"]')).toBeFocused();
  await page.keyboard.press('End');
  await expect(panel.locator('[data-language="ko"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
});
