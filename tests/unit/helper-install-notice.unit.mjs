import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => readFileSync(file, 'utf8');
const script = read('site/js/helper-landing-i18n-v1.js');
const locales = ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'];
const messages = Object.fromEntries(locales.map(locale =>
  [locale, JSON.parse(read(`tools/i18n-marketing-src/${locale}.json`)).messages]));
const keys = { cancelled: 'helper.landing.installCancelled', failed: 'helper.landing.installFailed' };

async function open(search, locale = 'en', catalogue = messages) {
  let notice = null;
  const document = {
    body: { classList: { contains: name => name === 'helper-page' } },
    documentElement: { dataset: { vozenLocale: locale } },
    createElement: tagName => ({ tagName, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } }),
    querySelector: selector => {
      if (selector === '.helper-hero__actions') return { before(node) { notice = node; } };
      return selector === '.helper-install-notice' ? notice : null;
    },
    querySelectorAll: () => [],
  };
  vm.runInNewContext(script, {
    document, URLSearchParams, location: { search }, addEventListener() {},
    window: { VOZEN_I18N: catalogue, addEventListener() {} },
  });
  await new Promise(resolve => setImmediate(resolve));
  return notice;
}

test('a Helper install that was cancelled or not confirmed is explained in every site language', async () => {
  for (const [outcome, key] of Object.entries(keys)) {
    for (const locale of locales) {
      assert.ok(messages[locale][key], `${locale} ${key}`);
      if (locale !== 'en') assert.notEqual(messages[locale][key], messages.en[key], `${locale} ${key}`);
      const notice = await open(`?install=${outcome}`, locale);
      assert.equal(notice?.textContent, messages[locale][key], `${locale} ${outcome}`);
      assert.equal(notice.attributes.role, 'status');
    }
    assert.equal((await open(`?install=${outcome}`, 'pt', {})).textContent, messages.en[key], 'English without a catalogue');
  }
});

test('the Helper page shows no notice for any other return value', async () => {
  for (const search of ['', '?install=', '?install=installed', '?install=toString', '?install=<b>x</b>', '?source=cancelled']) {
    assert.equal(await open(search), null, search);
  }
});

test('the notice has a place next to the Add to Discord button', () => {
  const page = read('site/helper/index.html');
  assert.match(page, /class="helper-hero__actions[ "]/);
  assert.match(page, /helper-landing-i18n-v1\.js/);
  assert.match(read('site/css/product-preview-v1.css'), /\.helper-install-notice \{/);
});
