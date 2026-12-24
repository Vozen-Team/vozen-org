import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const main = fs.readFileSync(new URL('../site/js/main-v51.js', import.meta.url), 'utf8');
const start = main.indexOf('  let helperSessionHandoffWired = false;');
const end = main.indexOf('  function cachedNavData()', start);
assert.ok(start >= 0 && end > start, 'Helper handoff source boundary');

// Only the `a[href*="..."]` list is supported: enough to tell panel links from public pages.
const matches = (href, selector) =>
  [...selector.matchAll(/a\[href\*="([^"]+)"\]/g)].some(([, part]) => href.includes(part));

async function scenario({ ready, code = null, href = '/panel/helper/#/servers', repeated = 3, changeToken = false }) {
  let finish;
  let token = 'fixture-account-token-not-a-real-secret';
  const promise = new Promise(resolve => { finish = resolve; });
  const navigations = [];
  const messages = [];
  let intercepted = 0;
  let exchanges = 0;
  let handler;
  class Element {
    href = new URL(href, 'https://vozen.test').href;
    closest(selector) {
      if (selector.includes('a[')) return matches(href, selector) ? this : null;
      return { append: element => messages.push(element) };
    }
    setAttribute() {}
    removeAttribute() {}
  }
  const context = vm.createContext({
    Element,
    PREMIUM_API_BASE: 'https://api.vozen.test',
    storedToken: () => token,
    currentAuthRevision: () => 1,
    bootstrapHelperSession: () => { exchanges++; return promise; },
    document: {
      addEventListener: (_event, callback) => { handler = callback; },
      getElementById: () => null,
      createElement: tag => ({
        tag, children: [], setAttribute() {}, replaceChildren(...children) { this.children = children; },
      }),
    },
    window: { location: { assign: target => navigations.push(target) } },
    t: key => key,
  });
  vm.runInContext(`${main.slice(start, end)}\nwireHelperSessionHandoff();`, context);
  const onLoad = exchanges;
  const target = new Element();
  for (let attempt = 0; attempt < repeated; attempt++) {
    handler({ target, button: 0, preventDefault() { intercepted++; }, defaultPrevented: false });
  }
  if (changeToken) token = null;
  finish({ ok: ready, code });
  await new Promise(resolve => setImmediate(resolve));
  return { navigations, messages, intercepted, onLoad, exchanges };
}

const opened = await scenario({ ready: true });
assert.equal(opened.navigations.length, 1, 'Repeated clicks must navigate only once');
// The exchange replaces the session that every open panel tab shares, so a page view must not start one.
assert.equal(opened.onLoad, 0, 'Viewing a page must not exchange the Helper session');
assert.equal(opened.exchanges, 1, 'A panel link exchanges the session once');
const failed = await scenario({ ready: false });
assert.equal(failed.navigations.length, 0, 'Failed session bridge must not navigate into a redirect loop');
assert.equal(failed.messages.length, 1, 'Failed bridge must display an accessible retry message');
assert.equal(failed.messages[0].textContent, 'panel.error');
const unreachable = await scenario({ ready: false, code: 'discord_bot_guild_unavailable' });
assert.equal(unreachable.messages[0].textContent, 'panel.error', 'A 502 keeps the retry message');
assert.equal(unreachable.messages[0].children.length, 0);
const withoutServers = await scenario({ ready: false, code: 'guild_not_managed' });
assert.equal(withoutServers.navigations.length, 0);
const [noServersText, separator, install] = withoutServers.messages[0].children;
assert.equal(noServersText, 'helper.noServers', 'An account without Helper is not told the server is unreachable');
assert.ok(separator.trim(), 'The sentence has no full stop, so the link must be visibly separated from it');
assert.equal(install.tag, 'a');
assert.equal(install.textContent, 'dashboard.addServer');
assert.equal(install.href, 'https://api.vozen.test/rust/api/install/start');
for (const href of ['/helper/', '../helper/', 'pt/helper/', '/pt/helper/']) {
  const visit = await scenario({ ready: false, href });
  assert.equal(visit.intercepted, 0, `${href} is a public page and must open normally`);
  assert.equal(visit.messages.length, 0);
}
assert.equal((await scenario({ ready: true, href: '/helper/#/servers' })).navigations.length, 1, 'Old panel links still need the session');
assert.equal((await scenario({ ready: true, changeToken: true })).navigations.length, 0, 'Changed/logged-out account must not navigate from a stale exchange');
console.log('Helper handoff behavior passed: single navigation, visible failure, stale-account guard.');

const bridgeStart = main.indexOf('  let helperSessionBridge = null;');
assert.ok(bridgeStart >= 0 && start > bridgeStart, 'Helper bridge source boundary');
let currentToken = 'fixture-alpha';
let revision = 1;
const requests = [];
const runtime = vm.createContext({
  AbortController,
  PREMIUM_API_BASE: 'https://api.vozen.test',
  window: { setTimeout, clearTimeout },
  storedToken: () => currentToken,
  currentAuthRevision: () => revision,
  fetch: (_url, options) => new Promise((resolve, reject) => {
    requests.push({ resolve, token: JSON.parse(options.body).token, signal: options.signal });
    options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  }),
});
vm.runInContext(main.slice(bridgeStart, start), runtime);
const bridge = () => vm.runInContext('bootstrapHelperSession()', runtime);
const existing = bridge();
const duplicate = bridge();
assert.equal(requests.length, 1, 'Only one call per current sign-in');
requests[0].resolve({ ok: true });
assert.deepEqual((await Promise.all([existing, duplicate])).map(result => result.ok), [true, true]);
currentToken = 'fixture-beta';
revision++;
const pending = bridge();
assert.equal(requests[1].token, 'fixture-beta', 'A prior successful exchange must not cover the new sign-in');
currentToken = 'fixture-gamma';
revision++;
const replacement = bridge();
assert.equal(requests[1].signal.aborted, true, 'An obsolete pending exchange must be aborted');
assert.equal((await pending).ok, false);
requests[2].resolve({ ok: false, json: async () => ({ code: 'guild_not_managed', message: 'guild_not_managed' }) });
const refused = await replacement;
assert.equal(refused.ok, false);
assert.equal(refused.code, 'guild_not_managed', 'The refusal reason reaches the page');
const retry = bridge();
assert.equal(requests[3].token, 'fixture-gamma');
requests[3].resolve({ ok: true });
assert.equal((await retry).ok, true);
currentToken = 'fixture-delta';
revision++;
const loggingOut = bridge();
vm.runInContext('clearHelperSessionBridge()', runtime);
assert.equal(requests[4].signal.aborted, true, 'Logout cancels its pending exchange');
assert.equal((await loggingOut).ok, false);
currentToken = 'fixture-epsilon';
revision++;
const gateway = bridge();
requests[5].resolve({ ok: false, json: async () => { throw new SyntaxError('HTML error page'); } });
const outage = await gateway;
assert.equal(outage.ok, false);
assert.equal(outage.code, null, 'An unreadable error body is an ordinary failure');
console.log('Helper session identity passed: duplicate requests, account replacement, retry, and logout.');

const profileStart = main.indexOf('  function cacheNavData(');
const profileEnd = main.indexOf('  function navDataForState(', profileStart);
assert.ok(profileStart >= 0 && profileEnd > profileStart, 'Profile synchronisation source boundary');
let nav = null;
const updates = [];
const profileContext = vm.createContext({
  NAV_USER_KEY: 'nav',
  AUTH_EXP_KEY: 'expiry',
  readSessionValue: key => key === 'nav' ? nav : null,
  writeSessionValue: (_key, value) => { nav = value; },
  storedToken: () => 'fixture-profile-session',
  currentAuthRevision: () => 1,
  normalizedExpiry: () => 1,
  persistAuth() {},
  publishAuth: update => updates.push(JSON.parse(update.nav).user.username),
});
vm.runInContext(main.slice(profileStart, profileEnd), profileContext);
vm.runInContext('cacheNavData({ user: { username: "Profile Alpha" } })', profileContext);
vm.runInContext('cacheNavData({ user: { username: "Profile Alpha" } })', profileContext);
nav = JSON.stringify({ user: { username: 'Profile received from another tab' } });
vm.runInContext('cacheNavData({ user: { username: "Profile received from another tab" } })', profileContext);
vm.runInContext('cacheNavData({ user: { username: "Profile Beta" } })', profileContext);
assert.deepEqual(updates, ['Profile Alpha', 'Profile Beta'], 'Only a changed profile is broadcast');
console.log('Repeated and cross-tab profile reads do not broadcast unchanged profiles.');
