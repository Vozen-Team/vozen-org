import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as parse5 from 'parse5';

const script = fs.readFileSync('site/js/main-v51.js', 'utf8');
const source = script.slice(
  script.indexOf('  let billingCheckoutOpener = null;'),
  script.indexOf('  const billingInterval = () =>'),
);
const settle = () => new Promise(resolve => setImmediate(resolve));
const locales = ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'];
const catalogue = vm.createContext({ window: { dispatchEvent() {} }, CustomEvent: function () {} });
for (const file of ['i18n-v41.js', 'i18n-v42.js']) {
  vm.runInContext(fs.readFileSync(`site/js/${file}`, 'utf8'), catalogue);
}
const dictionaries = catalogue.window.VOZEN_I18N;

// The real /premium page, translated: `find` understands descendant selectors made of classes.
const premiumPage = parse5.parse(fs.readFileSync('site/premium.html', 'utf8'));
function premiumCards(texts) {
  const attribute = (node, name) => node.attrs?.find(item => item.name === name)?.value;
  const has = (node, part) => part.split('.').slice(1).every(name => (attribute(node, 'class') || '').split(' ').includes(name));
  const text = node => node.value ?? (texts?.[attribute(node, 'data-i18n')] || node.childNodes.map(text).join(''));
  return function find(selector, root = premiumPage) {
    const [first, ...rest] = selector.split(' ');
    for (const node of root.childNodes || []) {
      if (has(node, first)) return rest.length ? find(rest.join(' '), node) : { textContent: text(node) };
      const found = find(selector, node);
      if (found) return found;
    }
    return null;
  };
}

// Runs the real checkout code against a page that only knows elements by id.
function openPage({ token = 'fixture-account-token', texts, address = 'https://vozen.test/premium' } = {}) {
  const live = new Map();
  class Node {
    constructor(id = '') {
      Object.assign(this, { id, hidden: false, dataset: {}, style: {}, children: [], listeners: {}, html: '', textContent: '' });
      this.classList = { add() {}, remove() {}, toggle() {} };
    }
    addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
    fire(type) { for (const handler of (!this.disabled && this.listeners[type]) || []) handler({ preventDefault() {} }); }
    setAttribute(name, value) { (this.attributes ||= {})[name] = value; }
    focus() { document.activeElement = this; }
    insertAdjacentHTML(_where, html) { this.inserted = html; this.children.push(...parse(html)); }
    querySelector(selector) { return selector.startsWith('#') ? live.get(selector.slice(1)) || null : new Node(); }
    get innerHTML() { return this.html; }
    set innerHTML(html) {
      for (const child of this.children) child.remove();
      this.html = html;
      this.children = parse(html);
    }
    remove() {
      for (const child of this.children) child.remove();
      if (live.get(this.id) === this) live.delete(this.id);
    }
  }
  function parse(html) {
    const [root, ...rest] = [...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => new Node(id));
    if (!root) return [];
    root.children = rest;
    for (const node of [root, ...rest]) live.set(node.id, node);
    return [root];
  }
  const document = {
    body: new Node(), documentElement: new Node(), activeElement: null,
    getElementById: id => live.get(id) || null,
  };
  const requests = [];
  const navigations = [];
  const addresses = [];
  const waits = [];
  const stripe = { alive: 0, mounted: [], hold: false, creations: [] };
  const context = vm.createContext({
    document,
    lang: 'en',
    PAYMENTS_ENABLED: true,
    PREMIUM_API_BASE: 'https://api.vozen.test',
    IS_ACCOUNT: new URL(address).pathname === '/account/',
    IS_PREMIUM: new URL(address).pathname === '/premium',
    DISCORD_MARK: '',
    URL,
    history: { replaceState: (_state, _title, url) => addresses.push(url) },
    HTMLButtonElement: class {},
    storedToken: () => token,
    forgetRefusedToken: () => { token = null; },
    panelState: { mode: 'ok', data: {} },
    loadPanel() {},
    login() {},
    $: premiumCards(texts),
    t: key => texts ? texts[key] : key === 'billing.alreadySubscribed' ? '{plan} already active' : key,
    esc: String,
    fetch: (url, options) => new Promise((resolve, reject) => {
      requests.push({
        path: new URL(url).pathname,
        body: JSON.parse(options.body),
        fail: () => reject(new TypeError('network')),
        reply: (status, body) => resolve({ ok: status < 300, status, json: async () => body }),
      });
    }),
    window: {
      scrollY: 0, scrollTo() {}, clearTimeout,
      setTimeout: (run, delay) => { waits.push(delay); return setImmediate(run); },
      location: { href: address, assign: url => navigations.push(url) },
      Stripe: () => ({
        createEmbeddedCheckoutPage: options => new Promise((resolve, reject) => {
          if (stripe.alive) { reject(new Error('You cannot have multiple Embedded Checkout objects.')); return; }
          stripe.alive += 1;
          const checkout = {
            mount: () => stripe.mounted.push(options.clientSecret),
            destroy: () => { stripe.alive -= 1; },
          };
          const creation = { options, finish: () => resolve(checkout) };
          stripe.creations.push(creation);
          if (!stripe.hold) creation.finish();
        }),
      }),
    },
  });
  vm.runInContext(source, context);
  const accept = () => {
    live.get('vozenBillingAccept').checked = true;
    live.get('vozenBillingConsent').fire('submit');
  };
  return {
    context, requests, navigations, addresses, waits, stripe,
    signOut: () => { token = null; },
    accept,
    // Chooses a plan and accepts the immediate start, as the buyer does.
    start: (plan, interval, seats) => { void context.startCheckout(plan, interval, seats); accept(); },
    node: id => live.get(id) || null,
    dialog: () => document.documentElement.inserted,
    text: () => live.get('vozenEmbeddedCheckout')?.html || '',
    session: name => ({ clientSecret: `cs_${name}`, publishableKey: 'pk_test_fixture', sessionId: `session_${name}` }),
  };
}

test('a late reply from a closed checkout never reaches the new one', async () => {
  const page = openPage();
  page.start('plus', 'monthly', 1);
  page.context.closeBillingCheckout();
  page.start('premium', 'yearly', 5);
  const [closed, current] = page.requests;
  current.reply(200, page.session('current'));
  await settle();
  closed.reply(200, page.session('closed'));
  await settle();
  assert.deepEqual(page.stripe.mounted, ['cs_current']);
  assert.equal(page.stripe.creations.length, 1);
  assert.equal(page.node('vozenBillingRetry'), null);
});

test('a late failure or sign-out from a closed checkout leaves the new one alone', async () => {
  const page = openPage();
  page.start('plus', 'monthly', 1);
  page.context.closeBillingCheckout();
  page.start('plus', 'yearly', 1);
  page.context.closeBillingCheckout();
  page.start('premium', 'monthly', 2);
  const [failed, signedOut, current] = page.requests;
  failed.fail();
  signedOut.reply(401, {});
  await settle();
  assert.equal(page.node('vozenBillingRetry'), null);
  assert.equal(page.node('vozenBillingModal').dataset.phase, 'payment');
  current.reply(200, page.session('current'));
  await settle();
  assert.deepEqual(page.stripe.mounted, ['cs_current']);
});

test('a Stripe form that finishes loading after its window closed is destroyed before the next one', async () => {
  const page = openPage();
  page.stripe.hold = true;
  page.start('plus', 'monthly', 1);
  page.requests[0].reply(200, page.session('closed'));
  await settle();
  page.context.closeBillingCheckout();
  page.start('premium', 'monthly', 2);
  page.requests[1].reply(200, page.session('current'));
  await settle();
  assert.equal(page.stripe.creations.length, 1, 'the next form waits for the one still loading');
  page.stripe.creations[0].finish();
  await settle();
  assert.equal(page.stripe.creations.length, 2);
  page.stripe.creations[1].finish();
  await settle();
  assert.deepEqual(page.stripe.mounted, ['cs_current']);
  assert.equal(page.stripe.alive, 1);
  assert.equal(page.node('vozenBillingRetry'), null);
});

test('retry replaces the failed attempt and completion confirms the paid session', async () => {
  const page = openPage();
  page.start('plus', 'monthly', 1);
  page.requests[0].reply(500, {});
  await settle();
  page.node('vozenBillingRetry').fire('click');
  page.requests[1].reply(200, page.session('retried'));
  await settle();
  assert.deepEqual(page.stripe.mounted, ['cs_retried']);
  void page.stripe.creations[0].options.onComplete();
  assert.equal(page.node('vozenBillingModal').dataset.phase, 'done');
  assert.equal(page.requests[2].path, '/api/billing/checkout/status');
  assert.deepEqual(page.requests[2].body, { session_id: 'session_retried' });
  page.requests[2].reply(200, { status: 'complete', paymentStatus: 'paid' });
  await settle();
  assert.equal(page.node('vozenBillingDoneText').textContent, 'billing.paymentReceived');
});

test('a dropped connection while the payment is confirmed does not stop the confirmation', async () => {
  const confirm = async (answers) => {
    const page = openPage();
    page.start('plus', 'monthly', 1);
    page.requests[0].reply(200, page.session('bought'));
    await settle();
    const confirmed = page.stripe.creations[0].options.onComplete();
    for (const [index, answer] of answers.entries()) {
      answer(page.requests[index + 1]);
      await settle();
      await settle();
    }
    await confirmed;
    return page.node('vozenBillingDoneText').textContent;
  };
  const drop = request => request.fail();
  assert.equal(await confirm([drop, request => request.reply(200, paid)]), 'billing.paymentReceived');
  assert.equal(await confirm([drop, drop, drop, drop, drop]), 'billing.pending');
});

test('a double click on the Stripe page button asks for one payment', async () => {
  const page = await refused('premium', 2, 503, 'stripe_unavailable');
  const button = page.node('vozenBillingHostedFallback');
  button.fire('click');
  button.fire('click');
  assert.deepEqual(page.requests.slice(1).map(request => request.path), ['/api/billing/checkout']);
  assert.equal(button.disabled, true);
  page.requests[1].reply(200, { url: 'https://checkout.stripe.com/fixture' });
  await settle();
  assert.deepEqual(page.navigations, ['https://checkout.stripe.com/fixture']);
  // Someone who comes back from Stripe still has Try again.
  assert.ok(!page.node('vozenBillingRetry').disabled);
});

test('a closed window is never sent to the Stripe page', async () => {
  const page = openPage();
  page.start('plus', 'monthly', 1);
  page.requests[0].reply(500, {});
  await settle();
  page.node('vozenBillingHostedFallback').fire('click');
  page.context.closeBillingCheckout();
  page.requests[1].reply(200, { url: 'https://checkout.stripe.com/fixture' });
  await settle();
  assert.deepEqual(page.navigations, []);
});

test('clicking outside closes the window except during the payment step', () => {
  const signedOut = openPage({ token: null });
  void signedOut.context.startCheckout('plus', 'monthly', 1);
  assert.equal(signedOut.node('vozenBillingModal').dataset.phase, 'auth');
  signedOut.node('vozenBillingBackdrop').fire('click');
  assert.equal(signedOut.node('vozenBillingModal'), null);

  const paying = openPage();
  paying.start('plus', 'monthly', 1);
  paying.node('vozenBillingBackdrop').fire('click');
  assert.ok(paying.node('vozenBillingModal'), 'a stray click must not discard the payment form');
  paying.node('vozenBillingClose').fire('click');
  assert.equal(paying.node('vozenBillingModal'), null);
});

async function refused(plan, seats, status, error) {
  const page = openPage();
  page.start(plan, 'monthly', seats);
  page.requests[0].reply(status, { error });
  await settle();
  return page;
}

test('an account that already has the plan is sent to change it, not to Stripe', async () => {
  for (const [plan, seats, name] of [['plus', 1, 'price.plus.name'], ['premium', 2, 'price.pro.name']]) {
    const page = await refused(plan, seats, 409, 'subscription_exists');
    assert.match(page.text(), new RegExp(`${name.replaceAll('.', '\\.')} already active`));
    assert.match(page.text(), /<a class="btn btn--primary" href="\/account\/">account\.changePlan<\/a>/);
    assert.equal(page.node('vozenBillingRetry'), null);
    assert.equal(page.node('vozenBillingHostedFallback'), null);
  }
});

test('too many attempts and paused payments say so without offering Stripe', async () => {
  const limited = await refused('plus', 1, 429, 'rate_limited');
  assert.match(limited.text(), /billing\.tooManyAttempts/);
  assert.ok(limited.node('vozenBillingRetry'));
  assert.equal(limited.node('vozenBillingHostedFallback'), null);

  const paused = await refused('plus', 1, 503, 'payments_disabled');
  assert.match(paused.text(), /price\.paused/);
  assert.equal(paused.node('vozenBillingRetry'), null);
  assert.equal(paused.node('vozenBillingHostedFallback'), null);
});

test('other failures still offer Retry and the Stripe page, which explains its own refusals', async () => {
  const page = await refused('premium', 2, 503, 'stripe_unavailable');
  assert.match(page.text(), /billing\.elementsUnavailable/);
  assert.ok(page.node('vozenBillingRetry'));
  page.node('vozenBillingHostedFallback').fire('click');
  assert.equal(page.requests[1].path, '/api/billing/checkout');
  page.requests[1].reply(409, { error: 'subscription_exists' });
  await settle();
  assert.match(page.text(), /price\.pro\.name already active/);
  assert.equal(page.node('vozenBillingHostedFallback'), null);
  assert.deepEqual(page.navigations, []);
});

test('the refusal texts exist in every site language and name the plan', () => {
  const tomorrow = { en: /tomorrow/, pt: /amanhã/, fr: /demain/, es: /mañana/, de: /morgen/, tr: /yarın/, ar: /غدًا/, zh: /明天/, ru: /завтра/, ko: /내일/ };
  for (const key of ['billing.alreadySubscribed', 'billing.tooManyAttempts']) {
    const texts = locales.map(locale => dictionaries[locale][key]);
    assert.ok(texts.every(Boolean), key);
    assert.equal(new Set(texts).size, locales.length, key);
  }
  for (const locale of locales) {
    const dictionary = dictionaries[locale];
    assert.equal(dictionary['billing.alreadySubscribed'].split('{plan}').length, 2, locale);
    assert.ok(dictionary['billing.alreadySubscribed'].includes(dictionary['account.changePlan']), `${locale} names the button as the account page does`);
    // The API blocks for 10 minutes or for the rest of the day and does not say which.
    assert.match(dictionary['billing.tooManyAttempts'], tomorrow[locale], locale);
  }
});

test('no payment is asked for until the box is ticked', () => {
  const page = openPage({ texts: dictionaries.en });
  void page.context.startCheckout('plus', 'monthly', 1);
  assert.equal(page.node('vozenBillingModal').dataset.phase, 'consent');
  assert.equal(page.node('vozenBillingConsentError').textContent, '', 'no message before the first try');

  page.node('vozenBillingConsent').fire('submit');
  const box = page.node('vozenBillingAccept');
  assert.equal(page.node('vozenBillingConsentError').textContent, 'Tick the box above to continue to checkout.');
  assert.equal(box.attributes['aria-invalid'], 'true');
  assert.equal(page.context.document.activeElement, box);
  // Neither way to the payment gets around the box.
  void page.context.continueBillingCheckout();
  void page.context.continueHostedBillingCheckout();
  assert.deepEqual(page.requests, []);
  assert.equal(page.node('vozenBillingModal').dataset.phase, 'consent');

  box.fire('change');
  assert.equal(page.node('vozenBillingConsentError').textContent, '');
  assert.equal(box.attributes['aria-invalid'], 'false');
  page.accept();
  assert.equal(page.node('vozenBillingModal').dataset.phase, 'payment');
  assert.deepEqual(page.requests.map(request => [request.path, request.body]), [
    ['/api/billing/checkout/elements', { plan: 'plus', interval: 'monthly', locale: 'en', start_consent: { accepted: true, version: '2026-12-23' } }],
  ]);
});

test('Retry and the Stripe page send the same consent, and a new window asks again', async () => {
  const page = openPage();
  const consent = { accepted: true, version: '2026-12-23' };
  page.start('premium', 'yearly', 2);
  page.requests[0].reply(500, {});
  await settle();
  page.node('vozenBillingRetry').fire('click');
  page.requests[1].reply(500, {});
  await settle();
  page.node('vozenBillingHostedFallback').fire('click');
  assert.deepEqual(page.requests.map(request => request.path),
    ['/api/billing/checkout/elements', '/api/billing/checkout/elements', '/api/billing/checkout']);
  for (const request of page.requests) assert.deepEqual(request.body.start_consent, consent);

  page.context.closeBillingCheckout();
  void page.context.startCheckout('premium', 'yearly', 2);
  assert.equal(page.node('vozenBillingModal').dataset.phase, 'consent');
  assert.ok(!page.node('vozenBillingAccept').checked);
  assert.equal(page.requests.length, 3);
});

test('the box is a real, empty checkbox with its label, message and Terms link in every language', () => {
  for (const key of ['billing.startConsent', 'billing.startConsentMissing']) {
    const texts = locales.map(locale => dictionaries[locale][key]);
    assert.ok(texts.every(Boolean), key);
    assert.equal(new Set(texts).size, locales.length, key);
  }
  // The version sent to the API names this wording: change both together.
  assert.equal(dictionaries.en['billing.startConsent'],
    'Start my plan now. I understand that once I use it I lose the 14-day right to cancel and get my money back.');
  for (const locale of locales) {
    const texts = dictionaries[locale];
    assert.match(texts['billing.startConsent'], /14/, locale);
    const html = openPage({ texts }).context.billingCheckoutModal('plus', 'monthly', 1);
    const form = html.slice(html.indexOf('<form '), html.indexOf('</form>'));
    assert.ok(form.includes('<input type="checkbox" id="vozenBillingAccept" required aria-describedby="vozenBillingConsentError">'), locale);
    assert.ok(form.includes(`<label for="vozenBillingAccept">${texts['billing.startConsent']}</label> <a href="/terms" target="_blank" rel="noopener">${texts['foot.terms']}</a>`), locale);
    assert.ok(form.includes('id="vozenBillingConsentError" role="alert"></p>'), locale);
  }
});

test('choosing 5 servers with an active Premium leads to Change plan instead of a second subscription', async () => {
  const page = await refused('premium', 5, 409, 'subscription_exists');
  assert.deepEqual(page.requests.map(request => request.body), [{ plan: 'max', interval: 'monthly', locale: 'en', start_consent: { accepted: true, version: '2026-12-23' } }]);
  assert.match(page.text(), /price\.pro\.name already active/);
  assert.match(page.text(), /href="\/account\/">account\.changePlan</);
  assert.equal(page.node('vozenBillingRetry'), null);
  assert.equal(page.node('vozenBillingHostedFallback'), null);
  assert.deepEqual(page.stripe.mounted, []);
});

// Completes a purchase whose payment Stripe reports with `status`, and returns the closing text.
async function buy(page, plan, seats, status) {
  page.start(plan, 'monthly', seats);
  page.requests[0].reply(200, page.session('bought'));
  await settle();
  void page.stripe.creations[0].options.onComplete();
  for (let poll = 1; page.requests[poll]; poll++) {
    page.requests[poll].reply(200, status);
    await settle();
    await settle();
  }
  return page.node('vozenBillingDoneText').textContent;
}

const paid = { status: 'complete', paymentStatus: 'paid' };
const processing = { status: 'complete', paymentStatus: 'unpaid' };

test('the closing text names the plan that was bought in every language', async () => {
  for (const locale of locales) {
    const texts = dictionaries[locale];
    for (const [key, status] of [['billing.paymentReceived', paid], ['billing.pending', processing]]) {
      const plus = await buy(openPage({ texts }), 'plus', 1, status);
      assert.equal(plus, texts[key].replace('{plan}', 'Vozen Plus'), locale);
      assert.ok(plus.includes('Vozen Plus') && !plus.includes('Premium'), `${locale}: ${plus}`);
      for (const seats of [2, 5]) {
        assert.equal(await buy(openPage({ texts }), 'premium', seats, status), texts[key].replace('{plan}', 'Vozen Premium'), locale);
      }
    }
  }
  for (const key of ['billing.paymentReceived', 'billing.pending', 'billing.yourPlan']) {
    assert.equal(new Set(locales.map(locale => dictionaries[locale][key])).size, locales.length, key);
  }
});

test('the closing text has no space inside a Chinese sentence', async () => {
  for (const status of [paid, processing]) {
    const page = await comeBack({ status, texts: dictionaries.zh });
    assert.doesNotMatch(page.node('vozenBillingDoneText').textContent, /\s/);
  }
});

// Opens the page as Stripe's own page sends the customer back to it. `account(read)` answers each reading of the account.
async function comeBack({ address = 'https://vozen.test/account/', status = paid, answer = request => request.reply(200, status), before = {}, account = () => ({}), ...options }) {
  const page = openPage({ texts: dictionaries.en, address: `${address}?checkout=return&session_id=cs_test_x`, ...options });
  page.context.panelState.data = before;
  page.reads = 0;
  page.context.loadPanel = async () => {
    page.reads += 1;
    page.context.panelState = { mode: 'ok', data: account(page.reads) };
  };
  const resumed = page.context.resumeBillingReturn();
  answer(page.requests[0]);
  assert.equal(await resumed, true);
  return page;
}

test('coming back from the Stripe page never guesses the plan', async () => {
  for (const [status, key] of [[paid, 'billing.paymentReceived'], [processing, 'billing.pending']]) {
    const page = await comeBack({ status });
    const text = page.node('vozenBillingDoneText').textContent;
    assert.equal(text, dictionaries.en[key].replace('{plan}', 'Your plan'));
    assert.doesNotMatch(text, /Premium|Plus/);
    assert.match(page.dialog(), /<h2 id="vozenBillingTitle">Your plan<\/h2><p>Secure payment handled by Stripe<\/p>/);
  }
});

test('coming back from the Stripe page says the payment is being processed when the check gets no answer', async () => {
  for (const answer of [
    request => request.fail(),
    request => request.reply(200, null),
    request => request.reply(429, { error: 'rate_limited' }),
    request => request.reply(503, { error: 'authorization_unavailable' }),
    request => request.reply(502, { error: 'stripe_unavailable' }),
    request => request.reply(502, { error: 'stripe_response' }),
    request => request.reply(504, null),
  ]) {
    const page = await comeBack({ answer });
    assert.equal(page.node('vozenBillingDoneText').textContent, dictionaries.en['billing.pending'].replace('{plan}', 'Your plan'));
    assert.equal(page.reads, 1, 'the account is read again');
  }
});

test('a payment id that the API refuses opens no payment window', async () => {
  for (const [status, error] of [[400], [401], [403, 'checkout_identity_mismatch'], [502, 'stripe_provider_rejected']]) {
    const page = openPage({ address: 'https://vozen.test/account/?checkout=return&session_id=cs_test_x' });
    const resumed = page.context.resumeBillingReturn();
    page.requests[0].reply(status, { error });
    assert.equal(await resumed, false, `${status} ${error}`);
    assert.equal(page.node('vozenBillingModal'), null);
  }
});

test('coming back from the Stripe page leaves a clean address', async () => {
  assert.deepEqual((await comeBack({})).addresses, ['/account/']);
  assert.deepEqual((await comeBack({ address: 'https://vozen.test/premium' })).addresses, ['/premium#plans']);
});

test('the account is read again until the paid plan shows up', async () => {
  const drain = async () => { for (let turn = 0; turn < 20; turn++) await settle(); };
  const plus = { plus: { active: true }, pass: { active: false } };
  const both = { plus: { active: true }, pass: { active: true } };
  // Someone who already has Plus and now paid for Premium: Plus alone is not the news.
  const late = await comeBack({ before: plus, account: read => read < 3 ? plus : both });
  await drain();
  assert.equal(late.reads, 3);

  const never = await comeBack({ account: () => ({ plus: { active: false }, pass: { active: false } }) });
  await drain();
  assert.equal(never.reads, 5);
  assert.equal(never.waits.reduce((total, wait) => total + wait, 0), 15_000);

  const signedOut = await comeBack({});
  signedOut.signOut();
  await drain();
  assert.equal(signedOut.reads, 1);
});

test('old home page links to the plans open the plans page', () => {
  const start = script.indexOf('  const PREMIUM_PLANS_URL = ');
  const redirect = script.slice(start, script.indexOf('  // Deterministic fixture for local visual QA.', start));
  const visit = (file, hash) => {
    const title = fs.readFileSync(`site/${file}`, 'utf8').match(/<body[^>]*data-i18n-document-title="([^"]+)"/)?.[1] ?? null;
    const visited = [];
    vm.runInNewContext(redirect, {
      document: { body: { getAttribute: name => name === 'data-i18n-document-title' ? title : null } },
      location: { hash, replace: url => visited.push(url) },
    });
    return visited;
  };
  for (const home of ['index.html', ...locales.slice(1).map(locale => `${locale}/index.html`)]) {
    assert.deepEqual(visit(home, '#premium'), ['/premium#plans'], home);
    assert.deepEqual(visit(home, ''), [], home);
    assert.deepEqual(visit(home, '#access_token=fixture&state=fixture'), [], home);
  }
  // This page still has its own section with that name.
  assert.deepEqual(visit('tts/index.html', '#premium'), []);
});

test('the closing step links to the account from every other page', () => {
  for (const [address, linked] of [['https://vozen.test/premium', true], ['https://vozen.test/account/', false]]) {
    const page = openPage({ address });
    const html = page.context.billingCheckoutModal('plus', 'monthly');
    assert.equal(/<a [^>]*href="\/account\/">account\.yourAccount<\/a>/.test(html.slice(html.indexOf('id="vozenBillingDone"'))), linked, address);
  }
});

test('the window says the price, the servers and the renewal of each of the six choices', () => {
  for (const locale of ['en', 'pt', 'ar']) {
    const texts = dictionaries[locale];
    for (const [plan, interval, seats, price, period] of [
      ['plus', 'monthly', 1, '€1.99', 'premium.monthPerUser'],
      ['plus', 'yearly', 1, '€18.99', 'premium.yearPerUser'],
      ['premium', 'monthly', 2, '€3.99', 'premium.monthServers2'],
      ['premium', 'monthly', 5, '€7.99', 'premium.monthServers5'],
      ['premium', 'yearly', 2, '€37.99', 'premium.yearServers2'],
      ['premium', 'yearly', 5, '€70.99', 'premium.yearServers5'],
    ]) {
      const page = openPage({ token: null, texts });
      void page.context.startCheckout(plan, interval, seats);
      const head = page.dialog().slice(0, page.dialog().indexOf('</header>'));
      assert.ok(head.includes(`<p class="billing-modal__offer">${price} ${texts[period]}</p>`), `${locale} ${plan} ${interval} ${seats}`);
      assert.ok(head.includes(texts['billing.renewal']));
      assert.ok(head.includes(`<a href="/terms" target="_blank" rel="noopener">${texts['foot.terms']}</a>`));
      assert.ok(head.includes(`<a href="/privacy" target="_blank" rel="noopener">${texts['foot.privacy']}</a>`));
    }
  }
  assert.equal(new Set(locales.map(locale => dictionaries[locale]['billing.renewal'])).size, locales.length);
});

test('both buy buttons state the renewal and link to the Terms', () => {
  const html = fs.readFileSync('site/premium.html', 'utf8');
  const actions = html.split('<div class="premium-card-action">').slice(1).map(part => part.slice(0, part.indexOf('</div>')))
    .filter(part => part.includes('data-billing-plan='));
  assert.equal(actions.length, 2);
  for (const action of actions) {
    // Translating replaces the whole text of an element, so the link has to stay outside it.
    assert.ok(action.includes(`<span data-i18n="billing.renewal">${dictionaries.en['billing.renewal']}</span> <a href="/terms" data-i18n="foot.terms">`));
  }
});

test('after sign-in the cards show the saved choice before the checkout opens', async () => {
  const loadPanel = script.slice(script.indexOf('  async function loadPanel()'), script.indexOf('  function discordDecorationAsset('));
  const resume = async purchase => {
    const page = openPage();
    const steps = [];
    const nothing = () => null;
    Object.assign(page.context, {
      $: selector => ({ click: () => steps.push(selector) }),
      IS_ACCOUNT_PREVIEW: false,
      panelLoadRevision: 0,
      musicReturn: false,
      readTokenFromHash: nothing,
      readSessionValue: nothing,
      setPanel: nothing,
      fetchWithTimeout: async () => ({ ok: true, status: 200, json: async () => ({}) }),
    });
    vm.runInContext(loadPanel, page.context);
    page.context.resumeBillingReturn = async () => false;
    page.context.readBillingIntent = () => purchase;
    page.context.startCheckout = (...choice) => steps.push(choice.join(' '));
    await page.context.loadPanel();
    await settle();
    return steps;
  };
  assert.deepEqual(await resume({ plan: 'premium', interval: 'yearly', seats: 5 }),
    ['.bill-toggle__btn[data-bill="year"]', '.seat-toggle__btn[data-seats="5"]', 'premium yearly 5']);
  assert.deepEqual(await resume({ plan: 'premium', interval: 'monthly', seats: 2 }),
    ['.bill-toggle__btn[data-bill="month"]', '.seat-toggle__btn[data-seats="2"]', 'premium monthly 2']);
  assert.deepEqual(await resume({ plan: 'plus', interval: 'yearly', seats: 1 }),
    ['.bill-toggle__btn[data-bill="year"]', 'plus yearly 1']);
});

test('leaving the payment form with Tab returns to the close button', () => {
  const page = openPage();
  page.start('plus', 'monthly', 1);
  page.node('vozenBillingFocusEnd').fire('focus');
  assert.equal(page.context.document.activeElement?.id, 'vozenBillingClose');
  // Outside the payment step the marker must be hidden with it, or Tab could never pass it.
  const payment = script.slice(script.indexOf('id="vozenBillingPayment"'), script.indexOf('id="vozenBillingDone"'));
  assert.ok(payment.indexOf('id="vozenEmbeddedCheckout"') < payment.indexOf('id="vozenBillingFocusEnd"'));
});

// Supports the tag, attribute and :not() selectors of the focus trap.
function matches(element, selector) {
  return selector.split(', ').some(part => {
    const excluded = [...part.matchAll(/:not\(([^)]+)\)/g)].map(([, inner]) => inner);
    const own = part.replace(/:not\([^)]+\)/g, '');
    const simple = rule => {
      const [, tag, id, name, value] = rule.match(/^([a-z]*)(?:#([\w-]+))?(?:\[([\w-]+)(?:='([^']*)')?\])?$/);
      return (!tag || element.tag === tag) && (!id || element.id === id)
        && (!name || (name in element && (value === undefined || element[name] === value)));
    };
    return simple(own) && !excluded.some(simple);
  });
}

test('Tab moves between the close button and the payment form in both directions', () => {
  const start = script.indexOf('    const billingModal = document.getElementById("vozenBillingModal");\n    if (billingModal && !billingModal.hidden && ev.key === "Tab")');
  const trap = script.slice(start, script.indexOf('    if (ev.key !== "Escape") return;', start));
  assert.ok(start > 0 && trap.includes('querySelectorAll'));
  const document = { activeElement: null };
  const element = values => ({ disabled: false, getClientRects: () => [{}], focus() { document.activeElement = this; }, ...values });
  const close = element({ tag: 'button', id: 'vozenBillingClose' });
  const frame = element({ tag: 'iframe' });
  const marker = element({ tag: 'span', id: 'vozenBillingFocusEnd', tabindex: '0' });
  const retry = element({ tag: 'button', id: 'vozenBillingRetry' });
  const press = (elements, from, shiftKey) => {
    let prevented = false;
    document.activeElement = from;
    document.getElementById = () => ({ hidden: false, querySelectorAll: selector => elements.filter(item => matches(item, selector)) });
    const context = vm.createContext({ document, ev: { key: 'Tab', shiftKey, preventDefault() { prevented = true; } } });
    vm.runInContext(`(() => {${trap}})()`, context);
    return { focused: document.activeElement, prevented };
  };
  assert.equal(press([close, frame, marker], close, false).prevented, false, 'Tab enters the payment form');
  assert.deepEqual(press([close, frame, marker], close, true), { focused: frame, prevented: true });
  assert.deepEqual(press([close, retry, marker], retry, false), { focused: close, prevented: true });
  assert.deepEqual(press([close, retry, marker], close, true), { focused: retry, prevented: true });
});
