import { expect, test } from '@playwright/test';

const token = 'synthetic-dashboard-login-token';

async function vozenSite(page) {
  const logins = [];
  let revoked = false;
  await page.route('https://api.vozen.org/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const signedIn = !revoked && route.request().headers().authorization === 'Bearer ' + token;
    if (path.startsWith('/api/dashboard/') || path === '/api/me/premium') {
      // The account request of the same page is refused first and forgets the login.
      if (revoked && path.startsWith('/api/dashboard/')) await new Promise(resolve => setTimeout(resolve, 400));
      if (!signedIn) return route.fulfill({ status: 401, json: { error: 'no_token' } });
      return route.fulfill({ json: {
        guilds: [{ id: '999', name: 'Login QA' }],
        user: { id: '1', username: 'QA' }, plus: { active: false }, pass: { active: false, servers: [] },
      } });
    }
    return route.fulfill({ json: {} });
  });
  await page.route('https://discord.com/**', route => {
    logins.push(new URL(route.request().url()).searchParams.get('state'));
    return route.fulfill({ contentType: 'text/html', body: 'Discord' });
  });
  const openDiscord = async (button = '#ppLogin') => {
    const before = logins.length;
    await page.locator(button).click();
    await expect.poll(() => logins.length).toBe(before + 1);
  };
  return {
    openDiscord,
    revoke() { revoked = true; },
    async logIn() {
      await openDiscord();
      const answer = new URLSearchParams({ access_token: token, state: logins.at(-1), expires_in: '604800' });
      await page.goto('/account/#' + answer, { waitUntil: 'commit' });
    },
  };
}
const returnTo = page => page.evaluate(() => sessionStorage.getItem('vozen.returnTo'));
const authReason = page => page.evaluate(() => sessionStorage.getItem('vozen.authReason'));

// Moves the end of the saved login to the past, as if it had been left for a week.
const expireLogin = (page, { newTab = false } = {}) => page.evaluate(closed => {
  const saved = JSON.parse(localStorage.getItem('vozen.ecosystem.auth.v2'));
  localStorage.setItem('vozen.ecosystem.auth.v2', JSON.stringify({ ...saved, expiresAt: Date.now() - 1000 }));
  if (closed) sessionStorage.clear();
  else sessionStorage.setItem('vozen.ecosystem.authexp', String(Date.now() - 1000));
}, newTab);

test('a visitor to the TTS dashboard who never signed in comes back after the login, and nothing is said to have expired', async ({ page }) => {
  const site = await vozenSite(page);
  await page.goto('/dashboard', { waitUntil: 'commit' });
  await expect(page).toHaveURL('/account/');
  await expect(page.locator('#ppLogin')).toBeVisible();
  await expect(page.locator('.ppanel__authhint')).toHaveCount(0);
  expect(await returnTo(page)).toBe('/dashboard');
  expect(await authReason(page)).toBe(null);
  await site.logIn();
  await expect(page).toHaveURL('/dashboard');
  await expect(page.locator('.dash-server')).toContainText('Login QA');
  expect(await returnTo(page)).toBe(null);
});

for (const [name, endLogin] of [
  ['past its date', page => expireLogin(page)],
  ['past its date in a new tab', page => expireLogin(page, { newTab: true })],
  ['refused by the API', (_page, site) => site.revoke()],
  ['refused by the API on another page', async (page, site) => {
    site.revoke();
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vozen.ecosystem.dtoken'))).toBe(null);
  }],
]) {
  test(`a login ${name} is said to have expired`, async ({ page }) => {
    const site = await vozenSite(page);
    await page.goto('/account/');
    await site.logIn();
    await expect(page.locator('#ppLogout')).toHaveCount(1);
    await endLogin(page, site);
    await page.goto('/dashboard', { waitUntil: 'commit' });
    await expect(page).toHaveURL('/account/');
    await expect(page.locator('.ppanel__authhint')).toContainText('Your Discord session expired');
    expect(await returnTo(page)).toBe('/dashboard');
    expect(await authReason(page)).toBe(null);
  });
}

test('an expired login is forgotten after a new one on another page', async ({ page }) => {
  const site = await vozenSite(page);
  await page.goto('/account/');
  await site.logIn();
  await expect(page.locator('#ppLogout')).toHaveCount(1);
  const login = await page.evaluate(() => localStorage.getItem('vozen.ecosystem.auth.v2'));
  await expireLogin(page);
  await page.goto('/');
  expect(await authReason(page)).toBe('account.sessionExpired');
  await page.evaluate(saved => localStorage.setItem('vozen.ecosystem.auth.v2', saved), login);
  await page.goto('/');
  await expect.poll(() => authReason(page)).toBe(null);
});

test('the account page never sends away someone who is already signed in', async ({ page }) => {
  const site = await vozenSite(page);
  await page.goto('/account/');
  await expect(page.locator('.ppanel__authhint')).toHaveCount(0);
  await site.logIn();
  await expect(page.locator('#ppLogout')).toHaveCount(1);
  await page.evaluate(() => sessionStorage.setItem('vozen.returnTo', '/dashboard'));
  await page.reload();
  await expect(page.locator('#ppLogout')).toHaveCount(1);
  await expect(page).toHaveURL('/account/');
});

test('a Music login forgets an earlier visit to the TTS dashboard, even if it is abandoned', async ({ page }) => {
  const site = await vozenSite(page);
  await page.goto('/account/?music=1');
  await page.evaluate(() => sessionStorage.setItem('vozen.returnTo', '/dashboard'));
  await site.openDiscord();
  await page.goto('/account/');
  await expect(page.locator('#ppLogin')).toBeVisible();
  expect(await returnTo(page)).toBe(null);
});

test('a purchase login forgets an earlier visit to the TTS dashboard', async ({ page }) => {
  const site = await vozenSite(page);
  await page.goto('/premium');
  await page.evaluate(() => sessionStorage.setItem('vozen.returnTo', '/dashboard'));
  await page.locator("[data-billing-plan='plus']").click();
  await site.openDiscord('#vozenBillingLogin');
  await page.goto('/account/');
  await expect(page.locator('#ppLogin')).toBeVisible();
  expect(await returnTo(page)).toBe(null);
});

test('the page to return to survives the first visit and is dropped when the login app changes', async ({ page }) => {
  await vozenSite(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('qa.first')) return;
    sessionStorage.setItem('qa.first', '1');
    sessionStorage.setItem('vozen.returnTo', '/dashboard');
  });
  await page.goto('/account/');
  await expect(page.locator('#ppLogin')).toBeVisible();
  expect(await returnTo(page)).toBe('/dashboard');
  await page.evaluate(() => sessionStorage.setItem('vozen.oauth.client', 'another-login-app'));
  await page.reload();
  await expect(page.locator('#ppLogin')).toBeVisible();
  expect(await returnTo(page)).toBe(null);
});

test('the login goes back to the Helper panel even when the account answer never ends', async ({ page }) => {
  const site = await vozenSite(page);
  await page.route('**/panel/helper', route => route.fulfill({ contentType: 'text/html', body: 'Panel' }));
  await page.goto('/account/');
  await page.evaluate(() => sessionStorage.setItem('vozen.returnTo', '/panel/helper'));
  // The headers arrive and the body does not.
  await page.addInitScript(() => {
    const real = window.fetch;
    window.fetch = (url, options) => (String(url).endsWith('/api/me/premium') ? Promise.resolve({
      ok: true, status: 200,
      json: () => new Promise((_resolve, reject) => options.signal?.addEventListener('abort', () => reject(options.signal.reason))),
    }) : real(url, options));
  });
  await site.logIn();
  await expect(page).toHaveURL('/panel/helper');
});

test('a Music login goes on to Music when another tab makes this page load the account again', async ({ page }) => {
  const site = await vozenSite(page);
  await page.addInitScript(() => addEventListener('click', event => {
    if (!event.target.closest?.('a.account-task--music')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    sessionStorage.setItem('qa.music', String(Number(sessionStorage.getItem('qa.music')) + 1));
  }, true));
  await page.goto('/account/?music=1');
  let requests = 0;
  let second;
  const answered = new Promise(resolve => { second = resolve; });
  await page.route('**/api/me/premium', async route => {
    requests += 1;
    if (requests === 1) {
      await page.evaluate(() => dispatchEvent(new Event('vozen:authsync')));
      await answered;
    } else second();
    return route.fallback();
  });
  await site.logIn();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('qa.music'))).toBe('1');
  expect(requests).toBe(2);
});

test('the Helper panel finds the name of the account after a login that started there', async ({ page }) => {
  const site = await vozenSite(page);
  await page.route('**/panel/helper', route => route.fulfill({ contentType: 'text/html', body: 'Panel' }));
  await page.goto('/account/');
  await page.evaluate(() => sessionStorage.setItem('vozen.returnTo', '/panel/helper'));
  await site.logIn();
  await expect(page).toHaveURL('/panel/helper');
  expect(await page.evaluate(() => sessionStorage.getItem('vozen.navuser'))).toContain('"username":"QA"');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vozen.ecosystem.auth.v2')).nav)).toContain('"username":"QA"');
});
