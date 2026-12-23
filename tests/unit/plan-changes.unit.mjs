import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as parse5 from 'parse5';

const read = (file) => fs.readFileSync(file, 'utf8');
const locales = ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'];
const catalogue = vm.createContext({ window: { dispatchEvent() {} }, CustomEvent: function () {} });
for (const file of ['i18n-v41.js', 'i18n-v42.js']) vm.runInContext(read(`site/js/${file}`), catalogue);
const dictionaries = catalogue.window.VOZEN_I18N;
const mainScript = read('site/js/main-v51.js');
const billingSource = mainScript.slice(
  mainScript.indexOf('  const planDialog = document.getElementById("planChangeDialog");'),
  mainScript.indexOf('  // Botão de login na navbar'),
);
const settle = () => new Promise(resolve => setImmediate(resolve));

// Runs the real billing code of the account page on its real elements, without a browser.
function accountPage({ locale = 'en', token = 'fixture-account-token' } = {}) {
  class Node {
    constructor(tag, attrs = {}) {
      const text = attrs.text || '';
      Object.assign(this, { tag, id: attrs.id, hidden: 'hidden' in attrs, disabled: 'disabled' in attrs, options: [], selected: '', textContent: text, open: false, listeners: {}, parts: {} });
      if (tag === 'option') this.value = attrs.value;
      if (tag === 'select') Object.defineProperty(this, 'value', {
        get: () => this.selected,
        set: value => { this.selected = this.options.some(option => option.value === value) ? value : ''; },
      });
    }
    append(option) { this.options.push(option); this.selected ||= option.value; }
    replaceChildren() { this.options = []; this.selected = ''; }
    querySelector(part) { return this.parts[part] ||= new Node(part); }
    addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
    fire(type) { return Promise.all((this.listeners[type] || []).map(handler => handler({ currentTarget: this, preventDefault() {} }))); }
    showModal() { this.open = true; }
    close() { this.open = false; void this.fire('close'); }
  }
  const nodes = new Map();
  const labels = new Map();
  (function walk(element) {
    const attrs = Object.fromEntries((element.attrs || []).map(({ name, value }) => [name, value]));
    if (attrs.id) {
      const node = new Node(element.tagName, attrs);
      nodes.set(attrs.id, node);
      for (const child of element.childNodes || []) if (child.tagName === 'option') {
        node.append(new Node('option', { value: child.attrs[0].value, text: child.childNodes[0].value }));
      }
    }
    if (attrs.for) labels.set(`label[for="${attrs.for}"]`, new Node('label'));
    for (const child of element.childNodes || []) walk(child);
  })(parse5.parse(read('site/account/index.html')));
  const requests = [];
  const page = { requests, logins: 0, reloads: 0, node: id => nodes.get(id), window: { location: { href: '', assign(url) { this.href = url; } }, addEventListener() {} } };
  const context = vm.createContext({
    document: { getElementById: id => nodes.get(id) || null, querySelector: selector => labels.get(selector), createElement: tag => new Node(tag) },
    window: page.window, URL, Intl, AbortSignal: { timeout() {} },
    PAYMENTS_ENABLED: true, PREMIUM_API_BASE: 'https://api.vozen.test', lang: locale,
    t: key => dictionaries[locale][key] ?? key,
    fmtDate: time => new Date(time).toISOString().slice(0, 10),
    storedToken: () => token, login: () => { page.logins += 1; }, loadPanel: () => { page.reloads += 1; },
    fetch: (url, options) => new Promise((resolve, reject) => requests.push({
      path: new URL(url).pathname.replace('/api/billing/', ''),
      body: options.body && JSON.parse(options.body),
      fail: async () => { reject(new TypeError('network')); await settle(); },
      reply: async (status, body) => {
        resolve({ ok: status < 300, status, json: async () => { if (body === undefined) throw new SyntaxError('not JSON'); return body; } });
        await settle();
      },
    })),
  });
  vm.runInContext(billingSource, context);
  return Object.assign(page, {
    signOut: () => { token = null; },
    status: () => nodes.get('planChangeStatus').textContent,
    last: () => requests.at(-1),
    choose(id, value) { nodes.get(`planChange${id}`).value = value; void nodes.get(`planChange${id}`).fire('change'); },
    disabled: () => ['Subscription', 'Plan', 'Interval', 'Preview', 'Confirm'].filter(id => nodes.get(`planChange${id}`).disabled),
    async open(...subscriptions) {
      void nodes.get('accountPlanChange').fire('click');
      await requests.at(-1).reply(200, { subscriptions });
      return page;
    },
    async preview(quote) {
      void nodes.get('planChangeForm').fire('submit');
      if (quote) await requests.at(-1).reply(200, quote);
    },
  });
}

const owned = { id: 'sub_premium', plan: 'premium', interval: 'monthly', periodEnd: 1_800_000_000, changeable: true, cancelToken: null };
const upgrade = { token: 'quote-token', amountDue: 400, currency: 'eur', deferred: false, effectiveAt: 1_790_000_000, plan: 'max', interval: 'monthly', recurringAmount: 799 };
test('paid plan changes still require confirmation and existing billing management remains available', () => {
  const script = read('site/js/main-v51.js');
  const account = read('site/account/index.html');
  assert.match(script, /if \(planDialog && PAYMENTS_ENABLED\)/);
  assert.match(account, /<dialog[^>]+id="planChangeDialog"/);
  assert.match(account, /id="planChangeConfirm" hidden(?:="")? disabled/);
  assert.match(script, /planApi\("change\/preview"/);
  assert.match(script, /planApi\("change\/confirm", \{ token \}\)/);
  assert.match(script, /planApi\("change\/cancel", \{ token \}\)/);
  assert.match(script, /if \(busy \|\| !pendingToken\) return;/);
  assert.match(account, /id="planChangeCancelScheduled" hidden(?:="")? disabled/);
  assert.match(script, /if \(busy \|\| !quote\) return;/);
  assert.match(script, /destination.hostname !== "invoice.stripe.com"/);
  const portal = script.slice(script.indexOf('document.getElementById("accountBilling")?.addEventListener'));
  assert.doesNotMatch(portal.split('// Botão de login')[0], /if \(!PAYMENTS_ENABLED\)/);
  assert.match(script, /pass\.inactiveServers/);
  assert.match(read('site/css/account-v7.css'), /\.plan-change::backdrop/);
  assert.match(read('site/css/account-v7.css'), /position: fixed !important; \/\* Override the site's body-child stacking rule/);
});

test('every plan-change text exists in the ten locales', () => {
  const literal = [...billingSource.matchAll(/\bcopy\(([^)]*)\)/g)]
    .flatMap(([, argument]) => [...argument.matchAll(/(?<!=== )"(\w+)"/g)].map(([, key]) => key));
  assert.ok(literal.includes('choose') && literal.includes('seats'));
  const used = new Set([...literal, 'subscription', 'plan', 'interval', 'monthly', 'yearly', 'cancelling', 'discount']);
  for (const locale of locales) {
    for (const key of used) {
      const text = dictionaries[locale][`account.plan.${key}`];
      assert.ok(text, `${locale} ${key}`);
      if (locale !== 'en') assert.notEqual(text, dictionaries.en[`account.plan.${key}`], `${locale} ${key}`);
    }
  }
});

test('the plan-change window speaks the language of the page', async () => {
  for (const locale of locales) {
    const page = accountPage({ locale });
    const texts = dictionaries[locale];
    assert.equal(page.node('accountPlanChange').querySelector('b').textContent, texts['account.changePlan']);
    assert.equal(page.node('accountPlanChange').querySelector('small').textContent, texts['account.plan.subtitle']);
    await page.open();
    assert.equal(page.node('planChangeTitle').textContent, texts['account.changePlan']);
    assert.equal(page.node('planChangePreview').textContent, texts['account.plan.preview']);
    assert.equal(page.status(), texts['account.plan.empty']);
  }
});

test('the five-server plan is labelled with its server count', async () => {
  for (const locale of locales) {
    const texts = dictionaries[locale];
    const five = `${texts['price.pro.name']}, ${texts['price.pro.seats5']}`;
    const page = await accountPage({ locale }).open(owned, { ...owned, id: 'sub_max', plan: 'max' });
    assert.deepEqual(page.node('planChangePlan').options.map(option => [option.value, option.textContent]), [
      ['plus', texts['price.plus.name']],
      ['premium', `${texts['price.pro.name']}, ${texts['price.pro.seats2']}`],
      ['max', five],
    ], locale);
    assert.equal(page.node('planChangeSubscription').options[1].textContent, `${five} / ${texts['account.plan.monthly']} (2)`);
    page.choose('Plan', 'max');
    await page.preview(upgrade);
    assert.deepEqual(page.last().body, { subscription_id: 'sub_premium', plan: 'max', interval: 'monthly' });
    assert.ok(page.status().startsWith(`${five}: ${texts['account.plan.next']}`), page.status());
  }
  assert.doesNotMatch(read('site/account/index.html'), />Max</);
});

test('every TTS dashboard setting has a name and a description in the ten locales', () => {
  const source = read('site/js/dashboard-v8.js');
  const { FIELD } = vm.runInNewContext(`(() => { ${source.slice(source.indexOf('  var FIELD = {'), source.indexOf('  function fieldCopy('))} return { FIELD }; })()`);
  assert.ok(Object.keys(FIELD).includes('stayInCall'));
  const fieldCopy = source.slice(source.indexOf('  function fieldCopy('), source.indexOf('  function sectionsFor(meta)'));
  for (const locale of locales) {
    const shown = vm.runInNewContext(`(${fieldCopy.trim()})`, { t: key => dictionaries[locale][key] });
    for (const field of Object.keys(FIELD)) for (const description of [false, true]) {
      const text = shown(field, description);
      assert.ok(text, `${locale} ${field}`);
      // "Soundboard (/sound)" is the same word in several languages.
      if (locale !== 'en' && field !== 'soundboard') {
        assert.notEqual(text, dictionaries.en[`dashboard.${description ? 'd' : 'f'}_${field}`], `${locale} ${field}`);
      }
    }
    // The second reminder is an invite to the support server; it does not ask people to support Vozen.
    assert.doesNotMatch(shown('votePromos', true), /Vozen/, locale);
  }
});

test('Manage subscription says what is wrong instead of always reporting an outage', async () => {
  for (const locale of locales) {
    const texts = dictionaries[locale];
    for (const [status, body, key] of [
      [404, { error: 'no_subscription' }, 'account.noPaidSubscription'],
      [401, { error: 'unauthorized' }, 'claim.loginAgain'],
      [404, undefined, 'account.billingUnavailable'],
      [502, { error: 'stripe_unavailable' }, 'account.billingUnavailable'],
      [200, undefined, 'account.billingUnavailable'],
    ]) {
      const page = accountPage({ locale });
      void page.node('accountBilling').fire('click');
      assert.equal(page.last().path, 'portal');
      assert.equal(page.node('accountBilling').disabled, true);
      await page.last().reply(status, body);
      assert.ok(texts[key], `${locale} ${key}`);
      assert.equal(page.node('accountBillingMessage').textContent, texts[key], `${locale} ${status}`);
      assert.equal(page.node('accountBilling').disabled, false);
      assert.equal(page.window.location.href, '');
    }
  }
  assert.equal(new Set(locales.map(locale => dictionaries[locale]['account.noPaidSubscription'])).size, locales.length);
  assert.doesNotMatch(dictionaries.zh['claim.loginAgain'], /[请录继续]/, 'the site is in Traditional Chinese');
});

test('Manage subscription opens the billing portal of a paying customer', async () => {
  const page = accountPage();
  void page.node('accountBilling').fire('click');
  await page.last().reply(200, { url: 'https://billing.stripe.com/p/session/fixture' });
  assert.equal(page.window.location.href, 'https://billing.stripe.com/p/session/fixture');
  assert.equal(page.node('accountBillingMessage').textContent, '');
});

test('the plan window without a subscription does not send people to a portal they cannot open', async () => {
  for (const locale of locales) {
    const page = await accountPage({ locale }).open();
    assert.equal(page.status(), dictionaries[locale]['account.plan.empty']);
    assert.doesNotMatch(page.status(), /Stripe/, locale);
    assert.deepEqual(page.disabled(), ['Subscription', 'Plan', 'Interval', 'Preview', 'Confirm']);
  }
});

const scheduled = { ...owned, changeable: false, cancelToken: 'cancel-token' };
const english = key => dictionaries.en[`account.plan.${key}`];

// Opens the window, asks for the five-server plan and confirms the quote.
async function confirming() {
  const page = await accountPage().open(owned);
  page.choose('Plan', 'max');
  await page.preview(upgrade);
  assert.deepEqual(page.disabled(), []);
  void page.node('planChangeConfirm').fire('click');
  assert.deepEqual([page.last().path, page.last().body], ['change/confirm', { token: 'quote-token' }]);
  return page;
}

test('the plan and period already in use cannot be previewed', async () => {
  const page = await accountPage().open(owned);
  assert.deepEqual(page.disabled(), ['Preview', 'Confirm']);
  assert.equal(page.status(), english('choose'));
  page.choose('Interval', 'yearly');
  assert.deepEqual(page.disabled(), ['Confirm']);
  page.choose('Interval', 'monthly');
  assert.deepEqual(page.disabled(), ['Preview', 'Confirm']);
  page.choose('Plan', 'plus');
  assert.deepEqual(page.disabled(), ['Confirm']);
});

test('a refused preview says why and can be tried again', async () => {
  for (const [status, error, text] of [
    [401, 'unauthorized', dictionaries.en['claim.loginAgain']],
    [409, 'subscription_not_changeable', english('choose')],
    [429, 'rate_limited', english('wait')],
    [502, 'preview_unavailable', english('unavailable')],
    [502, undefined, english('unavailable')],
    [503, 'payments_disabled', english('unavailable')],
  ]) {
    const page = await accountPage().open(owned);
    page.choose('Plan', 'max');
    void page.preview();
    await page.last().reply(status, error && { error });
    assert.equal(page.status(), text, `${status} ${error}`);
    assert.deepEqual(page.disabled(), ['Confirm'], `${status} ${error}`);
    await page.preview(upgrade);
    assert.equal(page.requests.length, 3);
    assert.equal(page.node('planChangeConfirm').hidden, false);
  }
});

test('subscriptions that cannot be read are not reported as a pending payment', async () => {
  for (const [status, error, text] of [
    [401, 'unauthorized', dictionaries.en['claim.loginAgain']],
    [429, 'rate_limited', english('wait')],
    [502, undefined, english('unavailable')],
  ]) {
    const page = accountPage();
    void page.node('accountPlanChange').fire('click');
    await page.last().reply(status, error && { error });
    assert.equal(page.status(), text, String(status));
    assert.equal(page.node('planChangeClose').disabled, false);
  }
  const offline = accountPage();
  void offline.node('accountPlanChange').fire('click');
  await offline.last().fail();
  assert.equal(offline.status(), english('unavailable'));
});

test('an expired quote can be previewed again in the same window', async () => {
  for (const [status, error] of [[400, 'preview_expired_or_invalid'], [409, 'preview_stale']]) {
    const page = await confirming();
    await page.last().reply(status, { error });
    assert.equal(page.status(), english('expired'));
    assert.deepEqual(page.disabled(), ['Confirm']);
    assert.equal(page.node('planChangePreview').hidden, false);
    await page.preview(upgrade);
    assert.equal(page.last().path, 'change/preview');
    assert.deepEqual(page.disabled(), []);
  }
});

test('a confirmation refused before reaching Stripe keeps the window usable', async () => {
  for (const [status, error, text] of [
    [401, 'unauthorized', dictionaries.en['claim.loginAgain']],
    [429, 'rate_limited', english('wait')],
    [503, 'payments_disabled', english('unavailable')],
    [503, 'authorization_unavailable', english('unavailable')],
    [502, 'subscription_unavailable', english('unavailable')],
    [404, 'subscription_unavailable', english('unavailable')],
  ]) {
    const page = await confirming();
    await page.last().reply(status, { error });
    assert.equal(page.status(), text, error);
    assert.deepEqual(page.disabled(), ['Confirm'], error);
  }
  const page = await accountPage().open(owned);
  page.choose('Plan', 'max');
  await page.preview(upgrade);
  page.signOut();
  void page.node('planChangeConfirm').fire('click');
  await settle();
  assert.equal(page.status(), dictionaries.en['claim.loginAgain']);
  assert.equal(page.requests.length, 2);
});

test('a confirmation with an unknown result asks to check for a pending payment and blocks another try', async () => {
  const attempts = [
    page => page.last().fail(),
    page => page.last().reply(502, undefined),
    page => page.last().reply(408, undefined),
    page => page.last().reply(500, { error: 'not_known_yet' }),
    page => page.last().reply(200, { status: 'payment_required', paymentUrl: 'https://example.com/invoice' }),
    ...['change_unavailable', 'invalid_change_response', 'schedule_needs_review', 'schedule_unavailable', 'invalid_schedule_response']
      .map(error => page => page.last().reply(502, { error })),
  ];
  for (const answer of attempts) {
    const page = await confirming();
    await answer(page);
    assert.equal(page.status(), english('error'));
    assert.deepEqual(page.disabled(), ['Subscription', 'Plan', 'Interval', 'Preview', 'Confirm']);
    assert.equal(page.window.location.href, '');
    void page.preview();
    void page.node('planChangeConfirm').fire('click');
    assert.equal(page.requests.length, 3, 'nothing is sent until the window is opened again');
    page.node('planChangeClose').fire('click');
    await page.open(owned);
    assert.equal(page.status(), english('choose'));
  }
});

test('removing a scheduled change explains an outdated window and can be tried again when nothing changed', async () => {
  for (const [status, error, text, retry] of [
    [400, 'preview_expired_or_invalid', english('reopen'), false],
    [409, 'pending_change_stale', english('reopen'), false],
    [401, 'unauthorized', dictionaries.en['claim.loginAgain'], true],
    [429, 'rate_limited', english('wait'), true],
    [503, 'authorization_unavailable', english('unavailable'), true],
    [502, 'schedule_needs_review', english('error'), false],
    [408, undefined, english('error'), false],
  ]) {
    const page = await accountPage().open(scheduled);
    const remove = page.node('planChangeCancelScheduled');
    assert.equal(page.status(), english('pendingChange'));
    void remove.fire('click');
    assert.deepEqual([page.last().path, page.last().body], ['change/cancel', { token: 'cancel-token' }]);
    assert.equal(remove.disabled, true);
    await page.last().reply(status, error && { error });
    assert.equal(page.status(), text, `${status} ${error}`);
    assert.deepEqual([remove.hidden, remove.disabled], [!retry, !retry], `${status} ${error}`);
    void remove.fire('click');
    assert.equal(page.requests.length, retry ? 3 : 2, `${status} ${error}`);
    if (!retry) continue;
    assert.deepEqual([page.last().path, page.last().body], ['change/cancel', { token: 'cancel-token' }]);
    await page.last().reply(200, { status: 'removed' });
    assert.equal(page.status(), english('removed'));
    assert.deepEqual([remove.hidden, remove.disabled], [true, true]);
  }
});

test('an outage while reading the subscriptions is not reported as having none', async () => {
  for (const [status, body] of [
    [503, { error: 'billing_unavailable' }],
    [503, { error: 'authorization_unavailable' }],
    [409, { error: 'billing_unavailable' }],
    [408, undefined],
    [200, undefined],
  ]) {
    for (const locale of locales) {
      const page = accountPage({ locale });
      void page.node('accountPlanChange').fire('click');
      await page.last().reply(status, body);
      assert.equal(page.status(), dictionaries[locale]['account.plan.unavailable'], `${locale} ${status}`);
      assert.deepEqual(page.disabled(), ['Subscription', 'Plan', 'Interval', 'Preview', 'Confirm']);
      page.node('planChangeClose').fire('click');
      await page.open(owned);
      assert.equal(page.status(), dictionaries[locale]['account.plan.choose']);
    }
  }
});

test('a subscription that cannot be changed is shown with the reason', async () => {
  for (const [reason, key] of [['cancelling', 'cancelling'], ['discount', 'discount'], ['other', 'other'], [undefined, 'other'], ['not_known_yet', 'other']]) {
    for (const locale of locales) {
      const texts = dictionaries[locale];
      const page = await accountPage({ locale }).open({ ...owned, plan: 'max', interval: 'yearly', changeable: false, reason });
      assert.equal(page.status(), texts[`account.plan.${key}`], `${locale} ${reason}`);
      assert.ok(page.status().includes(texts['account.manageSubscription']), `${locale} names the button as the account page does`);
      assert.deepEqual(['Subscription', 'Plan', 'Interval'].map(id => page.node(`planChange${id}`).value), ['sub_premium', 'max', 'yearly']);
      assert.deepEqual(page.disabled(), ['Plan', 'Interval', 'Preview', 'Confirm']);
      assert.equal(page.node('planChangeCancelScheduled').hidden, true);
    }
  }
});

test('the window starts on a subscription that can be changed and explains the other one', async () => {
  const plus = { ...owned, id: 'sub_plus', plan: 'plus', changeable: false, reason: 'cancelling' };
  const page = await accountPage().open(plus, owned);
  assert.equal(page.node('planChangeSubscription').value, 'sub_premium');
  assert.equal(page.status(), english('choose'));
  page.choose('Subscription', 'sub_plus');
  assert.equal(page.status(), english('cancelling'));
  assert.deepEqual(page.disabled(), ['Plan', 'Interval', 'Preview', 'Confirm']);
  page.choose('Subscription', 'sub_premium');
  page.choose('Plan', 'max');
  assert.deepEqual(page.disabled(), ['Confirm']);

  // A scheduled change is not changeable either, but it can be removed.
  const waiting = await accountPage().open(plus, { ...scheduled, reason: 'other' });
  assert.equal(waiting.status(), english('pendingChange'));
  assert.equal(waiting.node('planChangeCancelScheduled').disabled, false);
});
