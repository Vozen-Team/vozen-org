import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFile(path.join(root, relative), 'utf8');
const directTtsInvite = 'https://discord.com/oauth2/authorize?client_id=1523826014935842997';
const directHelperInvite = 'https://discord.com/oauth2/authorize?client_id=1526211106081734666';
const helperInstallStart = 'https://api.vozen.org/rust/api/install/start';
const ttsInstallStart = 'https://api.vozen.org/api/install/tts/start';

const [dashboard, dashboardInstallRedirect, installResultPage, installResultScript, helperRedirect, helperPanel, main, commands, installConfig, ttsInstall, ...publicPages] = await Promise.all([
  read('site/js/dashboard-v8.js'),
  read('site/js/dashboard-install-redirect-v1.js'),
  read('site/dashboard/index.html'),
  read('site/js/install-result-v1.js'),
  read('site/js/helper-redirect-v1.js'),
  read('apps/helper-panel/src/App.tsx'),
  read('site/js/main-v51.js'),
  read('site/js/commands-v1.js'),
  read('site/js/install-config-v1.js'),
  read('site/js/tts-install-v1.js'),
  ...[
    'site/tts.html',
    'site/tts/index.html',
    'site/helper.html',
    'site/helper/index.html',
    'site/commands/index.html',
  ].map(read),
]);

assert.match(main, /FALLBACK_INVITE_URL/);
assert.match(main, /const INVITE_PERMISSIONS = "326420745232";/);
for (const relative of await readdir(path.join(root, 'site'), { recursive: true })) {
  if (/\.(?:html|m?js)$/.test(relative)) {
    assert.equal((await read(path.join('site', relative))).includes('326420745216'), false,
      `old TTS invite permissions remain in ${relative}`);
  }
}
assert.match(main, /vozenTtsInstallHref/);
assert.match(commands, /vozenTtsInstallHref\("commands"\)/);
assert.match(commands, /"\/dashboard\?add=1"/);
assert.match(installConfig, /ttsStartEndpoint:\s*"https:\/\/api\.vozen\.org\/api\/install\/tts\/start"/);
assert.match(installConfig, /signed state/);
assert.match(ttsInstall, /api\\\.vozen\\\.org\\\/api\\\/install\\\/tts\\\/start/);
assert.match(ttsInstall, /"home", "tts-hero", "tts-pricing", "commands", "topgg"/);
const ttsInstallWindow = { VOZEN_INSTALL: { ttsStartEndpoint: ttsInstallStart } };
vm.runInNewContext(ttsInstall, { Set, window: ttsInstallWindow, document: { querySelectorAll: () => [] } });
for (const source of ['dashboard', 'retry']) {
  assert.equal(ttsInstallWindow.vozenTtsInstallHref(source), `${ttsInstallStart}?source=${source}`);
}
assert.equal(ttsInstallWindow.vozenTtsInstallHref('unknown'), null);
assert.match(ttsInstall, /removeAttribute\("target"\)/);
assert.equal(helperPanel.includes(helperInstallStart), true);

assert.match(dashboard, /TTS_INSTALL_START/);
assert.match(dashboard, /window\.location\.assign\(ttsInstallUrl\("dashboard"\)\)/);
assert.equal(dashboard.includes('https://discord.com/oauth2/authorize'), false);
assert.equal(dashboard.includes('TTS_INSTALL_STATE_KEY'), false);
assert.match(dashboardInstallRedirect, /query\.get\("add"\) === "1"/);
assert.match(dashboardInstallRedirect, /window\.location\.replace\(TTS_INSTALL_START\)/);
assert.equal(dashboardInstallRedirect.includes('https://discord.com/oauth2/authorize'), false);
let dashboardRedirect = null;
vm.runInNewContext(dashboardInstallRedirect, {
  URLSearchParams,
  window: {
    location: {
      search: '?add=1',
      replace(value) { dashboardRedirect = value; },
    },
  },
});
assert.equal(dashboardRedirect, `${ttsInstallStart}?source=home`);

assert.match(installResultPage, /name="robots" content="noindex,nofollow"/);
assert.match(installResultPage, /data-install-outcome="installed"/);
const installedSteps = installResultPage.match(/<section data-install-outcome="installed"[\s\S]*?<\/section>/)?.[0] || '';
assert.equal(installedSteps.match(/<li>/g)?.length, 3);
assert.match(installedSteps, /Run <code>\/setup<\/code>[\s\S]*run <code>\/join<\/code>[\s\S]*Test Vozen TTS/);
assert.match(installedSteps, /<a href="\/dashboard">Change settings later in the dashboard<\/a>/);
// The account page has no server list, so no step may send a new owner there.
assert.doesNotMatch(installedSteps, /Choose your server|select the server|\/account/);
assert.equal(installResultPage.includes('static.cloudflareinsights.com'), false);
assert.match(installResultScript, /new Set\(\["installed", "cancelled", "oauth_failed", "guild_missing", "check_server", "busy"\]\)/);
assert.match(installResultScript, /window\.location\.replace\("\/dashboard"\)/);
assert.equal(installResultScript.includes('innerHTML'), false);
assert.equal(installResultScript.includes('textContent = outcome'), false);
assert.equal(installResultScript.includes(ttsInstallStart), false);
let invalidOutcomeRedirect = null;
vm.runInNewContext(installResultScript, {
  Set,
  URLSearchParams,
  window: {
    location: {
      search: '?installed=0&install=unexpected',
      replace(value) { invalidOutcomeRedirect = value; },
    },
  },
});
assert.equal(invalidOutcomeRedirect, '/dashboard');
const outcomeSections = [...installResultPage.matchAll(/data-install-outcome="([^"]+)" hidden/g)].map((match) => match[1]);
for (const [outcome, flag, title] of [
  ['installed', '1', 'Vozen TTS is in your server'],
  ['cancelled', '0', 'Installation cancelled'],
  ['oauth_failed', '0', 'Discord authorization failed'],
  ['guild_missing', '0', 'Choose a server to finish'],
  ['check_server', '0', 'Check your server'],
  ['busy', '0', 'Too many attempts'],
]) {
  const heading = {};
  const sections = outcomeSections.map((name) => ({ name, hidden: true, getAttribute: () => name }));
  vm.runInNewContext(installResultScript, {
    Set,
    URLSearchParams,
    document: { getElementById: () => heading, querySelectorAll: () => sections },
    window: { location: { search: `?installed=${flag}&install=${outcome}`, replace: assert.fail } },
  });
  assert.equal(heading.textContent, title);
  assert.deepEqual(sections.filter((section) => !section.hidden).map((section) => section.name), [outcome]);
}
// A slow or repeated install may or may not have added the bot, so the page must not promise either.
const checkServerSection = installResultPage.match(/<section data-install-outcome="check_server"[\s\S]*?<\/section>/)?.[0] || '';
assert.match(checkServerSection, /may already be in your server/);
assert.match(checkServerSection, /\/api\/install\/tts\/start\?source=/);
const retrySources = [...installResultPage.matchAll(/\/api\/install\/tts\/start\?source=([a-z-]+)"/g)].map((match) => match[1]);
assert.deepEqual(retrySources, Array(5).fill('retry'));

assert.match(helperRedirect, /HELPER_INSTALL_URL/);
assert.match(helperRedirect, /window\.location\.replace\(HELPER_INSTALL_URL\)/);

for (const page of publicPages) {
  assert.equal(page.includes(directTtsInvite), false, 'public page still uses the direct TTS success-page invite');
  assert.equal(page.includes(directHelperInvite), false, 'public page still uses the direct Helper success-page invite');
}

assert.equal(publicPages[2].includes(helperInstallStart), true);
assert.equal(publicPages[3].includes(helperInstallStart), true);
// The pricing card has its own source; the top and bottom buttons share the hero one.
const localizedHelperPages = await Promise.all(['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']
  .map((locale) => read(`site/${locale}/helper/index.html`)));
for (const page of [publicPages[2], publicPages[3], ...localizedHelperPages]) {
  const sources = [...page.matchAll(/\/rust\/api\/install\/start(?:\?source=([a-z-]+))?"/g)].map((match) => match[1]);
  assert.deepEqual(sources, ['helper-hero', 'helper-pricing', 'helper-hero']);
}

assert.match(publicPages[0], /data-tts-install-source="tts-hero"/);
assert.match(publicPages[0], /data-tts-install-source="tts-pricing"/);
assert.match(publicPages[1], /tts-install-v1/);
assert.match(publicPages[4], /data-tts-install-source="commands"/);
assert.match(publicPages[4], /tts-install-v1/);

console.log('Product install redirect contracts are present.');
