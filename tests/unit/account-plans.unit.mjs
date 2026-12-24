import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => fs.readFileSync(file, 'utf8');
const script = read('site/js/main-v51.js');
const source = script.slice(script.indexOf('  function planRow('), script.indexOf('  function serverChips('));
const day = 24 * 60 * 60 * 1000;

function planRow(active, expiresAt) {
  const context = vm.createContext({
    ACCOUNT_ICONS: {}, t: key => `[${key}]`, esc: String, fmtDate: value => `date:${new Date(value).getTime()}`,
  });
  vm.runInContext(source, context);
  return context.planRow('premium', 'Vozen Premium', active, expiresAt, '');
}

const between = (start, end) => script.slice(script.indexOf(start), script.indexOf(end));

// Signed in on the account page; `answers` are the replies to each reading of the account.
function accountPanel(...answers) {
  const page = vm.createContext({
    IS_ACCOUNT: true, IS_ACCOUNT_PREVIEW: false, PREMIUM_API_BASE: 'https://api.vozen.test', panelState: { mode: 'hidden' },
    drawn: [], menu: [], readTokenFromHash: () => null, storedToken: () => 'fixture-account-token', readSessionValue: () => null,
    cacheNavData() {}, navDataForState: state => state.data, renderNavLogin: data => page.menu.push(data?.user.username),
    renderPanel: () => page.drawn.push(page.panelState.mode),
    resumeBillingReturn: async () => false, readBillingIntent: () => null,
    fetchWithTimeout: async () => {
      const data = answers.shift();
      return data ? { ok: true, status: 200, json: async () => structuredClone(data) } : { ok: false, status: 502 };
    },
  });
  vm.runInContext([
    between('  function setPanel(', '  window.addEventListener("vozen:authsync"'),
    between('  let panelLoadRevision = 0;', '  function discordDecorationAsset('),
  ].join('\n'), page);
  return page;
}

test('reading the account again draws it only when something changed', async () => {
  const free = { user: { id: '1', username: 'Rexy' }, plus: { active: false }, pass: null };
  const plus = { ...free, plus: { active: true, expiresAt: Date.now() + day } };
  const page = accountPanel(free, free, null, plus, plus);
  await page.loadPanel();
  assert.deepEqual(page.drawn, ['loading', 'ok']);
  await page.loadPanel();
  await page.loadPanel();
  assert.deepEqual(page.drawn, ['loading', 'ok'], 'the same account, or a failed reading, leaves the page alone');
  assert.equal(page.menu.at(-1), 'Rexy');
  assert.equal(page.menu.length, 3, 'the menu is still refreshed after a login in another tab');
  await page.loadPanel();
  assert.deepEqual(page.drawn, ['loading', 'ok', 'ok']);
  assert.equal(page.panelState.data.plus.active, true);
  await page.loadPanel();
  assert.equal(page.drawn.length, 3);
});

test('drawing the account while the log out question is open gives the page its scroll back', () => {
  const body = { locked: false, inserted: 0, classList: { add() { body.locked = true; }, remove() { body.locked = false; } }, insertAdjacentHTML() {
    body.inserted += 1;
    nodes.set('ppLogoutConfirm', { hidden: true, remove() { nodes.delete('ppLogoutConfirm'); } });
  } };
  const nodes = new Map();
  const page = vm.createContext({
    document: { body, activeElement: null, getElementById: id => nodes.get(id) || null }, logoutConfirmModal: () => '', logout() {},
  });
  vm.runInContext(between('  let logoutConfirmOpener = null;', '  // Esc fecha.'), page);
  const panel = { querySelector: () => ({}) };
  page.mountLogoutConfirm(panel);
  page.openLogoutConfirm();
  assert.equal(body.locked, true);
  page.mountLogoutConfirm(panel);
  assert.equal(body.locked, false);
  assert.equal(body.inserted, 2);
  // Another window that is open keeps its own lock.
  body.locked = true;
  page.mountLogoutConfirm(panel);
  assert.equal(body.locked, true);
});

test('an active plan past its paid date shows the renewal instead of a past end date', () => {
  const paidUntil = Date.now() - 60 * 60 * 1000;
  for (const value of [paidUntil, new Date(paidUntil).toISOString()]) {
    const html = planRow(true, value);
    assert.match(html, new RegExp(`\\[panel\\.renewing\\] date:${paidUntil}<`));
    assert.match(html, /\[account\.active\]/);
    assert.doesNotMatch(html, /activeUntil|expiredOn/);
  }
});

test('running, ended and undated plans keep their own text', () => {
  assert.match(planRow(true, Date.now() + day), /\[panel\.activeUntil\] date:/);
  assert.match(planRow(false, Date.now() - day), /\[panel\.expiredOn\] date:/);
  assert.doesNotMatch(planRow(true, null), /ppanel__plandate/);
});

test('the renewal text exists in every site language', () => {
  const context = vm.createContext({ window: { dispatchEvent() {} }, CustomEvent: function () {} });
  vm.runInContext(read('site/js/i18n-v41.js'), context);
  vm.runInContext(read('site/js/i18n-v42.js'), context);
  const texts = ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']
    .map(locale => context.window.VOZEN_I18N[locale]['panel.renewing']);
  assert.ok(texts.every(Boolean));
  assert.equal(new Set(texts).size, texts.length);
});
