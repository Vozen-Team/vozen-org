// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GuildContext } from './api';

const calls = vi.hoisted(() => ({ shop: vi.fn(), saveShopProduct: vi.fn(), createShopChannel: vi.fn() }));
vi.mock('./api', async () => ({ api: calls, ApiError: (await import('./api-errors')).ApiError }));

import { ApiError } from './api-errors';
import { EconomyShop } from './economy-shop';
import { shopText } from './economy-shop-i18n';

const page = { guildId: '10', staffChannel: null, failedNotices: 0, products: [], orders: [], nextCursor: null };
const limited = () => new ApiError('rate_limited', 429, 'rate_limited');
let root: Root;
let container: HTMLElement;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  calls.shop.mockReset().mockResolvedValue(page);
  calls.saveShopProduct.mockReset().mockResolvedValue({});
  calls.createShopChannel.mockReset().mockResolvedValue({ guildId: '10', channel: { id: '30', name: 'shop-orders' } });
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () => { root.render(<EconomyShop context={{ guildId: '10', channels: [], roles: [] } as unknown as GuildContext} localPreviewMode={false} />); });
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const alert = () => container.querySelector('[role="alert"]')?.textContent ?? '';
const nameField = () => container.querySelector<HTMLInputElement>('form input')!;
async function press(label: string) {
  await act(async () => { Array.from(container.querySelectorAll('button')).find(item => item.textContent === label)!.click(); });
}
async function addProduct() {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(nameField(), 'Sticker');
    nameField().dispatchEvent(new Event('input', { bubbles: true }));
  });
  await press(shopText('add'));
}

it('does not call a saved product failed when only the list could not be read again', async () => {
  calls.shop.mockRejectedValue(limited());
  await addProduct();
  expect(calls.saveShopProduct).toHaveBeenCalledTimes(1);
  expect(alert()).toBe('Saved, but the shop could not be updated on this page. Wait a moment and select Refresh.');
  expect(nameField().value).toBe('');
});

it('keeps the created channel when only the list could not be read again', async () => {
  calls.shop.mockRejectedValue(limited());
  await press(shopText('createChannel'));
  expect(alert()).toBe(shopText('reloadError'));
  expect(Array.from(container.querySelectorAll('option'), item => item.textContent)).toContain('#shop-orders');
});

it('says to wait when too many requests blocked the save, and keeps what was typed', async () => {
  calls.saveShopProduct.mockRejectedValue(limited());
  await addProduct();
  expect(alert()).toBe('Too many requests. Wait a moment and try again.');
  expect(nameField().value).toBe('Sticker');
  calls.createShopChannel.mockRejectedValue(limited());
  await press(shopText('createChannel'));
  expect(alert()).toBe('Too many requests. Wait a moment and try again.');
});

it('does not say that something was saved when Refresh fails', async () => {
  calls.shop.mockRejectedValue(limited());
  await press(shopText('refresh'));
  expect(alert()).toBe(shopText('loadError'));
});

it('has the new text in every language', () => {
  for (const locale of ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    expect(shopText('reloadError', locale as never), locale).toContain(shopText('refresh', locale as never));
    expect(shopText('reloadError', locale as never), locale).not.toBe(shopText('reloadError', 'en'));
  }
});
