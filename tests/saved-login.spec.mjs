import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const storeKey = 'vozen.ecosystem.auth.v2';
const clientId = readFileSync('site/js/oauth-config.js', 'utf8').match(/configured \|\| "(\d+)"/)[1];
const user = { id: '1', username: 'Saved QA' };
const login = (changes = {}) => ({
  version: 2, clientId, token: 'synthetic-saved-login-token', revision: 1,
  expiresAt: Date.now() + 86_400_000, nav: JSON.stringify({ user }), ...changes,
});

// A browser where the person signed in earlier and has no page of the site open.
async function browserWith(browser, baseURL, saved) {
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [{ origin: baseURL, localStorage: [{ name: storeKey, value: JSON.stringify(saved) }] }] },
  });
  await context.route(url => url.origin !== baseURL, route => (new URL(route.request().url()).pathname === '/api/me/premium'
    ? route.fulfill({ json: { guilds: [], user, plus: { active: false }, pass: { active: false, servers: [] } } })
    : route.fulfill({ json: {} })));
  return context;
}
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storeKey);
const reason = page => page.evaluate(() => sessionStorage.getItem('vozen.authReason'));
const account = page => page.locator('header.vozen-global-nav .nav__login');

const languages = ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'];
for (const path of ['/premium', '/commands/', '/helper/', ...languages.map(language => `/${language}/helper/`), '/music/']) {
  test(`${path} in a new tab keeps the saved login and shows the account`, async ({ browser, baseURL }) => {
    const saved = login();
    const context = await browserWith(browser, baseURL, saved);
    const page = await context.newPage();
    await page.goto(path);
    await expect(account(page)).toContainText(user.username);
    expect(await stored(page)).toMatchObject({ clientId, token: saved.token, expiresAt: saved.expiresAt });
    await context.close();
  });
}

test('a page that could not load the client id leaves the saved login alone', async ({ browser, baseURL }) => {
  const saved = login();
  const context = await browserWith(browser, baseURL, saved);
  await context.route('**/js/oauth-config.js*', route => route.abort());
  for (const path of ['/music/', '/premium']) {
    const page = await context.newPage();
    await page.goto(path);
    expect(await stored(page), path).toEqual(saved);
    // Another tab that shares its login must not make this one save it without the client id.
    await page.evaluate(({ token, nav, expiresAt }) => {
      const channel = new BroadcastChannel('vozen.ecosystem.auth.v1');
      channel.postMessage({ type: 'session', token, nav, revision: 2, expiresAt });
      channel.postMessage({ type: 'profile', nav, revision: 2 });
    }, saved);
    await expect(account(page)).toContainText(user.username);
    expect(await stored(page), path).toEqual(saved);
    await page.close();
  }
  await context.close();
});

test('an old copy in a tab does not delete a newer login made in another tab', async ({ browser, baseURL }) => {
  const saved = login();
  const context = await browserWith(browser, baseURL, saved);
  for (const path of ['/premium', '/helper/', '/commands/', '/']) {
    const page = await context.newPage();
    await page.addInitScript(id => {
      if (sessionStorage.getItem('vozen.oauth.client')) return;
      sessionStorage.setItem('vozen.oauth.client', id);
      sessionStorage.setItem('vozen.ecosystem.dtoken', 'synthetic-old-login-token');
      sessionStorage.setItem('vozen.ecosystem.authexp', String(Date.now() - 1000));
    }, clientId);
    await page.goto(path);
    await expect(account(page)).toContainText(user.username);
    expect(await stored(page), path).toMatchObject({ token: saved.token, expiresAt: saved.expiresAt });
    await page.close();
  }
  await context.close();
});

for (const [name, changes, told] of [
  ['of another client id', { clientId: '1' }, null],
  ['past its date', { expiresAt: Date.now() - 1000 }, 'account.sessionExpired'],
]) {
  test(`a saved login ${name} is still dropped`, async ({ browser, baseURL }) => {
    const context = await browserWith(browser, baseURL, login(changes));
    const page = await context.newPage();
    await page.goto('/music/');
    expect(await stored(page)).toBe(null);
    expect(await reason(page)).toBe(told);
    await expect(account(page)).not.toContainText(user.username);
    await context.close();
  });
}

test('a login that the API refuses in one tab does not delete a newer login made in another tab', async ({ browser, baseURL }) => {
  const saved = login();
  const context = await browserWith(browser, baseURL, saved);
  await context.route('**/api/me/premium', route => (route.request().headers().authorization === 'Bearer ' + saved.token
    ? route.fallback() : route.fulfill({ status: 401, json: { error: 'no_token' } })));
  const page = await context.newPage();
  await page.addInitScript(id => {
    if (sessionStorage.getItem('vozen.oauth.client')) return;
    sessionStorage.setItem('vozen.oauth.client', id);
    sessionStorage.setItem('vozen.ecosystem.dtoken', 'synthetic-old-login-token');
    sessionStorage.setItem('vozen.ecosystem.authexp', String(Date.now() + 60_000));
  }, clientId);
  await page.goto('/');
  await expect(account(page)).toContainText(user.username);
  expect(await stored(page)).toMatchObject({ token: saved.token, expiresAt: saved.expiresAt });
  expect(await reason(page)).toBe(null);
  await context.close();
});

test('a page without the client id does not delete the saved login when its own old copy is refused', async ({ browser, baseURL }) => {
  const saved = login();
  const context = await browserWith(browser, baseURL, saved);
  await context.route('**/js/oauth-config.js*', route => route.abort());
  let refused = 0;
  await context.route('**/api/me/premium', route => {
    refused += 1;
    return route.fulfill({ status: 401, json: { error: 'no_token' } });
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    if (sessionStorage.getItem('qa.first')) return;
    sessionStorage.setItem('qa.first', '1');
    sessionStorage.setItem('vozen.ecosystem.dtoken', 'synthetic-old-login-token');
    sessionStorage.setItem('vozen.ecosystem.authexp', String(Date.now() + 60_000));
  });
  await page.goto('/premium');
  await expect.poll(() => refused).toBe(1);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vozen.ecosystem.dtoken'))).toBe(null);
  expect(await stored(page)).toEqual(saved);
  await context.close();
});

test('a new sign-in in another tab makes the end of the old session old news', async ({ browser, baseURL }) => {
  const saved = login();
  const context = await browserWith(browser, baseURL, saved);
  await context.route('**/api/me/premium', route => route.fulfill({ status: 401, json: { error: 'no_token' } }));
  const page = await context.newPage();
  await page.goto('/');
  await expect.poll(() => reason(page)).toBe('account.sessionExpired');
  const other = await context.newPage();
  await other.goto('/404.html');
  await other.evaluate(({ nav, expiresAt }) => {
    new BroadcastChannel('vozen.ecosystem.auth.v1').postMessage({ type: 'session', token: 'synthetic-newer-login-token', nav, revision: Date.now() + 60_000, expiresAt });
  }, saved);
  await expect(account(page)).toContainText(user.username);
  expect(await reason(page)).toBe(null);
  await context.close();
});
