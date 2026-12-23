import { expect, test } from '@playwright/test';

const token = 'synthetic-plan-change-token';
const owned = { id: 'sub_premium', plan: 'premium', interval: 'monthly', periodEnd: 1_900_000_000, changeable: true, cancelToken: null };
const quote = { token: 'quote-token', amountDue: 400, currency: 'eur', deferred: false, effectiveAt: 1_890_000_000, plan: 'max', interval: 'monthly', recurringAmount: 799 };

// `answers` maps a billing route to its replies, in order; the last one repeats.
async function openDialog(page, subscriptions, answers = {}) {
  const requests = [];
  await page.addInitScript(value => {
    window.VOZEN_ECOSYSTEM_CLIENT_ID = '123456789012345678';
    sessionStorage.setItem('vozen.oauth.client', window.VOZEN_ECOSYSTEM_CLIENT_ID);
    sessionStorage.setItem('vozen.ecosystem.dtoken', value);
    sessionStorage.setItem('vozen.ecosystem.authexp', String(Date.now() + 3_600_000));
  }, token);
  await page.route('https://api.vozen.org/**', route => {
    const request = route.request();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const path = new URL(request.url()).pathname;
    if (path === '/api/me/premium') return route.fulfill({ headers, json: { user: { id: '323456789012345678', username: 'QA' }, plus: { active: false }, pass: { active: true, seats: 2, used: 0, servers: [], expiresAt: Date.now() + 86_400_000 } } });
    const name = path.replace('/api/billing/', '');
    if (name === 'plans') return route.fulfill({ headers, json: { subscriptions } });
    const replies = answers[name];
    if (!replies) return route.fulfill({ status: 404, headers });
    requests.push(name);
    return route.fulfill({ headers, ...(replies.length > 1 ? replies.shift() : replies[0]) });
  });
  await page.goto('/account/');
  await page.getByRole('button', { name: 'Change plan' }).click();
  return { requests, dialog: page.getByRole('dialog', { name: 'Change plan' }), status: page.locator('#planChangeStatus') };
}

test('the current plan and period cannot be previewed', async ({ page }) => {
  const { dialog } = await openDialog(page, [owned]);
  const preview = dialog.getByRole('button', { name: 'Preview change' });
  await expect(dialog.getByLabel('New plan')).toHaveValue('premium');
  await expect(dialog.getByLabel('New plan').locator('option:checked')).toHaveText('Vozen Premium, 2 servers');
  await expect(preview).toBeDisabled();
  await dialog.getByLabel('Billing interval').selectOption('yearly');
  await expect(preview).toBeEnabled();
  await dialog.getByLabel('Billing interval').selectOption('monthly');
  await expect(preview).toBeDisabled();
});

test('an expired quote can be previewed again', async ({ page }) => {
  const { dialog, status, requests } = await openDialog(page, [owned], {
    'change/preview': [{ json: quote }],
    'change/confirm': [{ status: 400, json: { error: 'preview_expired_or_invalid' } }],
  });
  await dialog.getByLabel('New plan').selectOption('max');
  await dialog.getByRole('button', { name: 'Preview change' }).click();
  await expect(status).toContainText('Vozen Premium, 5 servers');
  await dialog.getByRole('button', { name: 'Confirm and pay' }).click();
  await expect(status).toHaveText('This quote expired. Preview the change again.');
  await dialog.getByRole('button', { name: 'Preview change' }).click();
  await expect(dialog.getByRole('button', { name: 'Confirm and pay' })).toBeEnabled();
  expect(requests).toEqual(['change/preview', 'change/confirm', 'change/preview']);
});

test('a confirmation with an unknown result keeps the pending-payment warning', async ({ page }) => {
  const { dialog, status } = await openDialog(page, [owned], {
    'change/preview': [{ json: quote }],
    'change/confirm': [{ status: 502, json: { error: 'change_unavailable' } }],
  });
  await dialog.getByLabel('New plan').selectOption('max');
  await dialog.getByRole('button', { name: 'Preview change' }).click();
  await dialog.getByRole('button', { name: 'Confirm and pay' }).click();
  await expect(status).toContainText('check for a pending payment');
  await expect(dialog.getByRole('button', { name: 'Preview change' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeEnabled();
});

for (const [reason, text] of [
  ['cancelling', 'The renewal of this subscription is cancelled. To change the plan, resume it first in Manage subscription.'],
  ['discount', 'This subscription has a discount, so its plan cannot be changed here. Ask on our support server or open Manage subscription.'],
]) {
  test(`a subscription that cannot be changed says why (${reason})`, async ({ page }) => {
    const { dialog, status } = await openDialog(page, [{ ...owned, interval: 'yearly', changeable: false, reason }]);
    await expect(status).toHaveText(text);
    await expect(dialog.getByLabel('Subscription')).toHaveValue('sub_premium');
    await expect(dialog.getByLabel('New plan')).toHaveValue('premium');
    await expect(dialog.getByLabel('New plan')).toBeDisabled();
    await expect(dialog.getByLabel('Billing interval')).toHaveValue('yearly');
    await expect(dialog.getByLabel('Billing interval')).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Preview change' })).toBeDisabled();
  });
}
