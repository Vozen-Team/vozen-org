import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const main = fs.readFileSync(new URL('../site/js/main-v51.js', import.meta.url), 'utf8');
const start = main.indexOf('  let helperSessionHandoffWired = false;');
const end = main.indexOf('  function cachedNavData()', start);
assert.ok(start >= 0 && end > start, 'Helper handoff source boundary');

async function scenario({ ready, repeated = 3, changeToken = false }) {
  let finish;
  let token = 'fixture-account-token-not-a-real-secret';
  const promise = new Promise(resolve => { finish = resolve; });
  const navigations = [];
  const messages = [];
  let handler;
  class Element {
    href = 'https://vozen.test/panel/helper/#/servers';
    closest(selector) { return selector.includes('a[') ? this : { append: element => messages.push(element) }; }
    setAttribute() {}
    removeAttribute() {}
  }
  const context = vm.createContext({
    Element,
    storedToken: () => token,
    currentAuthRevision: () => 1,
    bootstrapHelperSession: () => promise,
    document: {
      addEventListener: (_event, callback) => { handler = callback; },
      getElementById: () => null,
      createElement: () => ({ setAttribute() {} }),
    },
    window: { location: { assign: href => navigations.push(href) } },
    t: () => 'Could not reach the server. Please try again.',
  });
  vm.runInContext(`${main.slice(start, end)}\nwireHelperSessionHandoff();`, context);
  const target = new Element();
  for (let attempt = 0; attempt < repeated; attempt++) {
    handler({ target, button: 0, preventDefault() {}, defaultPrevented: false });
  }
  if (changeToken) token = null;
  finish(ready);
  await new Promise(resolve => setImmediate(resolve));
  return { navigations, messages };
}

assert.equal((await scenario({ ready: true })).navigations.length, 1, 'Repeated clicks must navigate only once');
const failed = await scenario({ ready: false });
assert.equal(failed.navigations.length, 0, 'Failed session bridge must not navigate into a redirect loop');
assert.equal(failed.messages.length, 1, 'Failed bridge must display an accessible retry message');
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
assert.deepEqual(await Promise.all([existing, duplicate]), [true, true]);
currentToken = 'fixture-beta';
revision++;
const pending = bridge();
assert.equal(requests[1].token, 'fixture-beta', 'A prior successful exchange must not cover the new sign-in');
currentToken = 'fixture-gamma';
revision++;
const replacement = bridge();
assert.equal(requests[1].signal.aborted, true, 'An obsolete pending exchange must be aborted');
assert.equal(await pending, false);
requests[2].resolve({ ok: false });
assert.equal(await replacement, false);
const retry = bridge();
assert.equal(requests[3].token, 'fixture-gamma');
requests[3].resolve({ ok: true });
assert.equal(await retry, true);
currentToken = 'fixture-delta';
revision++;
const loggingOut = bridge();
vm.runInContext('clearHelperSessionBridge()', runtime);
assert.equal(requests[4].signal.aborted, true, 'Logout cancels its pending exchange');
assert.equal(await loggingOut, false);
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
