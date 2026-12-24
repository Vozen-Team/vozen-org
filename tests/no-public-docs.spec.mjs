import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

test('public pages and the Helper dashboard have no documentation navigation', async ({ page }) => {
  for (const route of ['/', '/pt/', '/tts/', '/pt/tts/', '/music/', '/helper/', '/pt/helper/', '/commands/', '/status.html', '/premium.html', '/account/', '/dashboard/', '/panel/helper-tracker/', '/panel/collection/']) {
    await page.goto(route);
    await expect(page.locator('a[href*="/docs/"], a[href^="docs/"], a[data-i18n="ecosystem.docs"]')).toHaveCount(0);
    await expect(page.locator('.nav__links a[href*="commands/"]').first()).toHaveCount(1);
  }
  // Cloudflare applies this file; the local test server does not.
  const redirects = await readFile('deploy/cloudflare/_redirects', 'utf8');
  for (const route of ['/docs', '/docs/*']) expect(redirects.split(/\r?\n/)).toContain(`${route} /commands/ 301`);
  // The Portuguese pages above set the language of this visit; a new visit opens in English.
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('/helper/');
  await expect(page.locator('.helper-story-copy h3')).toHaveText(['Protection', 'Private tickets', 'Events', 'Levels & roles', 'Auto replies', 'Server tools']);
  await expect(page.locator('.helper-tools-links > span')).toHaveText(['Core', 'Insights', 'Studio']);
});
