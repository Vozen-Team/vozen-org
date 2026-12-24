// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('./App', () => ({ default: () => null }));
vi.mock('./i18n', () => ({ isSupportedLocale: () => false, setHelperLocale: () => undefined }));
vi.mock('./achievements-page', () => ({ AchievementsPage: () => null }));
vi.mock('../../../site/js/tab-title-v1.js', () => ({}));

afterEach(() => { window.history.replaceState(null, '', '/'); document.body.innerHTML = ''; vi.resetModules(); });

it.each([
  ['/panel/helper-tracker/?installed=1', true],
  ['/panel/helper-tracker/', false],
  ['/panel/helper-tracker/?installed=0', false],
])('keeps the result of adding Helper when the address %s is cleaned', async (address, installed) => {
  window.history.replaceState(null, '', address);
  document.body.innerHTML = '<div id="root"></div>';
  await import('./main');
  expect(window.location.pathname + window.location.search).toBe('/panel/');
  const { installReturnPending } = await import('./install-return');
  expect(installReturnPending()).toBe(installed);
}, 20_000);
