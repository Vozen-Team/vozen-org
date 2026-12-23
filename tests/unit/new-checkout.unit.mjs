import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as parse5 from 'parse5';

const read = file => fs.readFileSync(file, 'utf8');
const script = read('site/js/main-v51.js');
const documentNodes = file => {
  const found = [];
  function visit(node) {
    found.push(node);
    for (const child of node.childNodes || []) visit(child);
  }
  visit(parse5.parse(read(file)));
  return found;
};
const checkoutClosed = /Payments (?:are )?temporarily disabled|Checkout will return|Payments are not available|temporarily unavailable|temporariamente indispon/i;
const attrs = node => Object.fromEntries((node.attrs || []).map(({name, value}) => [name, value]));

test('Premium selection announces billing totals and keeps seat selection independent', () => {
  const note = {dataset: {i18n: 'premium.preview.monthlyAnnouncement'}, textContent: 'Showing monthly prices.'};
  const html = {dataset: {vozenLocale: 'en'}};
  const makeGroup = (kind, values) => {
    const buttons = values.map(value => ({
      dataset: {[kind]: value}, attributes: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      closest() { return this; },
    }));
    return {buttons, contains: button => buttons.includes(button),
      querySelectorAll: () => buttons,
      addEventListener(_, handler) { this.click = handler; }};
  };
  const period = makeGroup('bill', ['month', 'year']);
  const seats = makeGroup('seats', ['2', '5']);
  vm.runInNewContext(read('site/js/premium-preview-v1.js'), {
    window: {VOZEN_I18N: {en: {}, pt: {}}},
    document: {
      documentElement: html,
      querySelectorAll: selector => selector.startsWith('[data-i18n') ? [note] : [period, seats],
      getElementById: () => note,
    },
  });
  period.click({target: period.buttons[1]});
  assert.equal(note.textContent, 'Showing full yearly totals.');
  assert.deepEqual(period.buttons.map(button => button.attributes['aria-pressed']), ['false', 'true']);
  seats.click({target: seats.buttons[1]});
  assert.equal(note.textContent, 'Showing full yearly totals.');
  assert.deepEqual(seats.buttons.map(button => button.attributes['aria-pressed']), ['false', 'true']);
  period.click({target: period.buttons[0]});
  assert.equal(note.textContent, 'Showing monthly prices.');
  html.dataset.vozenLocale = 'pt';
  period.click({target: period.buttons[1]});
  assert.equal(note.dataset.i18n, 'premium.preview.yearlyAnnouncement');
  assert.equal(note.textContent, 'A mostrar o total anual.');
});

test('paid plans can start checkout while product pages still link to their prices', () => {
  assert.match(script, /const PAYMENTS_ENABLED = true;/);
  const premium = documentNodes('site/premium.html');
  const paidButtons = premium.filter(node => node.tagName === 'button' && attrs(node)['data-billing-plan']);
  assert.deepEqual(paidButtons.map(node => attrs(node)['data-billing-plan']), ['plus', 'premium']);
  for (const button of paidButtons) {
    assert.equal(attrs(button).disabled, undefined);
    assert.equal(attrs(button)['data-i18n'], 'price.checkout');
  }
  assert.ok(!premium.some(node => attrs(node).id === 'paymentsNotice' && attrs(node)['data-i18n'] === 'price.paused'));
  for (const file of ['site/tts.html', 'site/helper.html', 'site/tts/index.html', 'site/helper/index.html']) {
    const nodes = documentNodes(file);
    const links = nodes.filter(node => node.tagName === 'a' && attrs(node).href === '/premium#plans');
    assert.ok(links.length >= 2, file);
    const pricing = nodes.find(node => ['premium', 'plans'].includes(attrs(node).id));
    assert.ok(pricing, `${file}: pricing section`);
    assert.doesNotMatch(parse5.serialize(pricing), checkoutClosed);
  }
  assert.doesNotMatch(read('site/js/global-nav-v1.js'), /<span[^>]+premium-disabled/);
});

test('the Music page and the guides never say that checkout is closed', () => {
  const guides = ['', 'pt/'].flatMap(locale => ['vozen-vs-generic-discord-tts', 'helper-moderation-tickets-roles']
    .map(guide => `site/${locale}guides/${guide}/index.html`));
  for (const file of ['site/music/index.html', ...guides]) {
    const main = documentNodes(file).find(node => node.tagName === 'main');
    assert.ok(main, file);
    assert.doesNotMatch(parse5.serialize(main), checkoutClosed, file);
  }
  for (const file of guides) assert.doesNotMatch(read(file), /private panel|painel privado/i, file);
  const plans = documentNodes('site/music/index.html').find(node => attrs(node).id === 'plans');
  const intro = plans.childNodes.find(node => node.tagName === 'header');
  assert.match(parse5.serialize(intro), /<a href="\/premium#plans">/);
});

test('the terms describe the paid subscription while payments are enabled', () => {
  assert.match(script, /const PAYMENTS_ENABLED = true;/);
  const main = documentNodes('site/terms.html').find(node => node.tagName === 'main');
  const terms = parse5.serialize(main).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  assert.doesNotMatch(terms, /temporarily unavailable|not an offer|reintroduced|checkout is disabled/i);
  for (const fact of [
    /Stripe processes the payment/,
    /price is the one shown at checkout/,
    /renew automatically every month or every year/,
    /cancel at any time in your Account, under Manage subscription/,
    /If you only cancel, or if a refund was refused, this stops the next renewal and you keep access until the end of the period you already paid for/,
    /Payments already made are not returned in that case/,
    /smaller plan starts at the end of the current paid period/,
    /ask for a refund on the support server as long as the plan has not been used/,
    /counts as used once you activate it on a server or use a paid function after buying it/,
    /After that, the payment is not refunded/,
    /If we accept the refund, we return the payment and remove the subscription at once: your access ends and nothing renews/,
    /Rights that the law does not allow us to remove still apply, such as a remedy for a faulty service/,
    /the 14-day right of withdrawal where the legal conditions for it are met/,
    /Nothing in these terms limits mandatory consumer rights/,
  ]) assert.match(terms, fact);
  // The box at checkout asks for that consent. The terms must not say that everyone has already lost the right.
  assert.doesNotMatch(terms, /withdrawal[^.]*\blost\b|non-refundable|no refunds/i);
});

test('the Helper page says that Plus upgrades both TTS and Music in every language', () => {
  const context = vm.createContext({window: {dispatchEvent() {}}, CustomEvent: function () {}});
  vm.runInContext(read('site/js/i18n-v41.js'), context);
  vm.runInContext(read('site/js/i18n-v42.js'), context);
  for (const locale of ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    const note = JSON.parse(read(`tools/i18n-marketing-src/${locale}.json`)).messages['premium.plusHelperNote'];
    assert.match(note, /Plus.*TTS.*Music/, locale);
    assert.equal(context.window.VOZEN_I18N[locale]['premium.plusHelperNote'], note, locale);
  }
  const english = JSON.parse(read('tools/i18n-marketing-src/en.json')).messages['premium.plusHelperNote'];
  for (const file of ['site/helper.html', 'site/helper/index.html']) assert.ok(read(file).includes(english), file);
});

test('paused checkout entry points make no requests or provider calls', () => {
  for (const name of ['openBillingCheckout', 'continueHostedBillingCheckout', 'continueBillingCheckout', 'startCheckout']) {
    const start = script.indexOf(`function ${name}(`);
    assert.ok(start >= 0, name);
    const header = script.slice(start, script.indexOf('\n', start));
    const guard = script.slice(script.indexOf('\n', start) + 1).split('\n')[0];
    assert.match(guard, /if \(!PAYMENTS_ENABLED\) return/);
    vm.runInNewContext(`${header}\n${guard}\n}; ${name}()`, { PAYMENTS_ENABLED: false });
  }
});

test('checkout labels agree in public and account locale catalogues', () => {
  const context = vm.createContext({window: {dispatchEvent() {}}, CustomEvent: function () {}});
  vm.runInContext(read('site/js/i18n-v41.js'), context);
  vm.runInContext(read('site/js/i18n-v42.js'), context);
  for (const locale of ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    const publicCopy = JSON.parse(read(`tools/i18n-marketing-src/${locale}.json`)).messages;
    assert.equal(context.window.VOZEN_I18N[locale]['price.checkout'], publicCopy['price.checkout']);
    assert.ok(context.window.VOZEN_I18N[locale]['panel.login']);
    assert.ok(context.window.VOZEN_I18N[locale]['claim.help.close']);
  }
});

test('all six checkout selections send only the intended plan, interval, site language and consent', () => {
  const source = script.slice(script.indexOf('  function checkoutRequestBody()'), script.indexOf('  async function continueHostedBillingCheckout()'));
  for (const interval of ['monthly', 'yearly']) {
    for (const [plan, seats, expected] of [['plus', 1, 'plus'], ['premium', 2, 'premium'], ['premium', 5, 'max']]) {
      const body = vm.runInContext(`const lang = 'zh'; const billingRequest = ${JSON.stringify({plan, seats, interval, startConsent: true})}; ${source}; JSON.stringify(checkoutRequestBody())`, vm.createContext({}));
      assert.deepEqual(JSON.parse(body), {plan: expected, interval, locale: 'zh', start_consent: {accepted: true, version: '2026-12-23'}});
    }
  }
});

test('checkout requires identity before any provider-session request', () => {
  const hosted = script.slice(script.indexOf('  async function continueHostedBillingCheckout()'), script.indexOf('  async function mountPaymentElement('));
  const embedded = script.slice(script.indexOf('  async function continueBillingCheckout()'), script.indexOf('  async function resumeBillingReturn()'));
  for (const source of [hosted, embedded]) {
    assert.ok(source.indexOf('storedToken()') < source.indexOf('await fetch('));
    assert.match(source, /setBillingPhase\("auth"\); return;/);
  }
  assert.match(script, /result\?\.status === "complete" && result\?\.paymentStatus === "paid"/);
});

test('checkout retains the site font outside the locked page body', () => {
  const modalRule = read('site/css/billing-v3.css').match(/\.billing-modal \{([^}]+)\}/)[1];
  assert.ok(/font-family:/.test(modalRule), 'modal must not inherit the browser serif default');
});

test('legacy product URLs use the current TTS Premium benefits', () => {
  for (const file of ['site/tts.html', 'site/helper.html']) {
    const html = read(file);
    assert.doesNotMatch(html, /Google HD/i, file);
    assert.match(html, /Kokoro neural engine/, file);
  }
  const questions = documentNodes('site/tts.html')
    .filter(node => node.tagName === 'script' && attrs(node).type === 'application/ld+json')
    .map(node => JSON.parse(node.childNodes[0].value))
    .find(data => data['@type'] === 'FAQPage').mainEntity;
  const benefits = questions.find(question => question.name === 'What does Premium include?').acceptedAnswer.text;
  assert.match(benefits, /Kokoro/);
  assert.match(benefits, /live transcription with personal Plus or server Premium/);
});
