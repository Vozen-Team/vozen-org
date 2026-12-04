import { expect, test } from '@playwright/test';

const accountToken = 'synthetic-premium-account-token';
const first = { id: '123456789012345678', name: 'Vozen Lab' };
const second = { id: '223456789012345678', name: 'Vozen QA' };

test('Premium command preselects the server and Account adds and removes licences', async ({ page }) => {
  const assigned = [first];
  const mutations = [];
  await page.addInitScript(token => {
    window.VOZEN_ECOSYSTEM_CLIENT_ID = '123456789012345678';
    sessionStorage.setItem('vozen.oauth.client', window.VOZEN_ECOSYSTEM_CLIENT_ID);
    sessionStorage.setItem('vozen.ecosystem.dtoken', token);
    sessionStorage.setItem('vozen.ecosystem.authexp', String(Date.now() + 3_600_000));
  }, accountToken);
  await page.route('https://api.vozen.org/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization',
      'access-control-allow-methods': 'GET, PUT, DELETE, OPTIONS',
    };
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (!path.startsWith('/api/me/premium')) return route.fulfill({ status: 404, headers });
    expect(request.headers().authorization).toBe('Bearer ' + accountToken);
    if (method === 'PUT') {
      expect(path).toBe('/api/me/premium/servers/' + second.id);
      assigned.push(second);
      mutations.push('added');
    }
    if (method === 'DELETE') {
      expect(path).toBe('/api/me/premium/servers/' + first.id);
      assigned.splice(assigned.indexOf(first), 1);
      mutations.push('removed');
    }
    const json = method !== 'GET' ? { ok: true }
      : path.endsWith('/servers') ? { guilds: assigned.includes(second) ? [] : [second] }
      : { user: { id: '323456789012345678', username: 'QA' }, plus: { active: false },
          pass: { active: true, seats: 2, used: assigned.length, servers: assigned, expiresAt: Date.now() + 86_400_000 } };
    return route.fulfill({ headers, json });
  });

  await page.goto('/account/?premium-server=' + second.id);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('combobox')).toHaveValue(second.id);
  expect(mutations).toEqual([]);
  await dialog.getByRole('button', { name: 'Activate Premium' }).click();
  await expect(page.getByRole('button', { name: 'Remove Premium from Vozen QA' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add a Premium server' })).toBeDisabled();

  await page.getByRole('button', { name: 'Remove Premium from Vozen Lab' }).click();
  await expect(dialog).toContainText('Vozen Lab');
  await dialog.getByRole('button', { name: 'Remove Premium' }).click();
  await expect(page.getByRole('button', { name: 'Add a Premium server' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Remove Premium from Vozen Lab' })).toHaveCount(0);
  expect(mutations).toEqual(['added', 'removed']);
});

for (const ownsPass of [true, false]) {
  test(`Helper role panels show the correct Premium action (pass: ${ownsPass})`, async ({ page }) => {
    let activated = false;
    const guild = { id: first.id, name: first.name, permissions: '32', canManage: true };
    await page.route('https://api.vozen.org/**', route => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      let json = { guildId: guild.id, totalCases: 0 };
      if (path.endsWith('/api/me')) json = { id: accountToken, guildId: guild.id, expiresAt: '2099-01-01T00:00:00Z' };
      if (path.endsWith('/api/guilds')) json = { guilds: [guild] };
      if (path.endsWith('/api/config/features')) json = { guildId: guild.id, features: [{
        key: 'community.role_panels', label: 'Role panels', category: 'community',
        description: 'Manage Discord role panels.', available: true, configurable: true, maturity: 'operational',
        enabled: false, premium_required: true, premium_unlocked: activated,
      }] };
      if (path.endsWith('/api/premium/server')) {
        if (route.request().method() === 'POST') {
          expect(ownsPass).toBe(true);
          expect(route.request().postDataJSON()).toEqual({ guild_id: guild.id });
          activated = true;
        }
        json = { guild_premium: activated, pass_active: ownsPass, used: Number(activated), seats: ownsPass ? 2 : 0 };
      }
      return route.fulfill({ json });
    });
    await page.goto('/panel/features/?category=community');
    const card = page.locator('.feature-grid article').filter({ hasText: 'Role panels' });
    if (!ownsPass) {
      await expect(card.getByRole('link', { name: 'View Premium' })).toBeVisible();
      return;
    }
    await expect(card.getByRole('link', { name: 'View Premium' })).toHaveCount(0);
    await card.getByRole('button', { name: 'Activate Premium' }).click();
    await expect(page.getByRole('dialog')).toContainText(first.name);
    await page.getByRole('button', { name: 'Yes, activate' }).click();
    await expect(card.getByRole('button', { name: 'Configure' })).toBeVisible();
    expect(activated).toBe(true);
  });
}
