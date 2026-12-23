import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { localize } from '../../tools/build-localized-pages.mjs';

const read = file => readFileSync(file, 'utf8');
const catalogue = locale => JSON.parse(read(`tools/i18n-marketing-src/${locale}.json`));
const dictionary = Object.fromEntries(['en', 'pt', 'fr'].map(locale => [locale, catalogue(locale).messages]));

const storage = values => ({
  getItem: key => values[key] ?? null,
  setItem: (key, value) => { values[key] = String(value); },
});

function pageContext({ chosen, visit, stored } = {}) {
  const root = { dataset: chosen ? { vozenLocale: chosen } : {} };
  const context = {
    window: { VOZEN_I18N: dictionary, addEventListener() {} },
    document: {
      documentElement: root,
      body: { dataset: { vozenStaticPage: 'status' } },
      title: '',
      querySelectorAll: () => [],
      querySelector: () => null,
    },
  };
  for (const [name, key, value] of [['sessionStorage', 'vozen.visitLang', visit], ['localStorage', 'vozen.lang', stored]]) {
    Object.defineProperty(context, name, {
      get() {
        if (visit === undefined && stored === undefined) throw new Error('storage blocked');
        return storage(value === undefined ? {} : { [key]: value });
      },
    });
  }
  return context;
}

test('status and legal pages use the language chosen on the page when storage is blocked', () => {
  const source = read('site/js/static-pages-i18n-v1.js');
  for (const [state, lang, title] of [
    [{ chosen: 'pt' }, 'pt-PT', 'pt'],
    [{ chosen: 'pt', visit: 'fr' }, 'pt-PT', 'pt'],
    [{ visit: 'fr', stored: 'pt' }, 'fr', 'fr'],
    [{ stored: 'fr' }, 'en', 'en'],
    [{}, 'en', 'en'],
  ]) {
    const context = pageContext(state);
    vm.runInNewContext(source, context);
    assert.equal(context.document.documentElement.lang, lang, JSON.stringify(state));
    assert.equal(context.window.VOZEN_PAGE_T('status.title', ''), dictionary[title]['status.title']);
  }
});

test('the command catalogue uses the language chosen on the page when storage is blocked', () => {
  const source = read('site/js/commands-v1.js');
  const start = source.indexOf('  const locale = () => {');
  const locale = source.slice(start, source.indexOf('  const interpolate =', start));
  assert.ok(start > 0 && locale.length > 0);
  for (const [state, expected] of [
    [{ chosen: 'pt' }, 'pt'],
    [{ chosen: 'pt', visit: 'fr' }, 'pt'],
    [{ visit: 'fr', stored: 'pt' }, 'fr'],
    [{ stored: 'fr' }, 'en'],
    [{}, 'en'],
  ]) assert.equal(vm.runInNewContext(`${locale}; locale()`, pageContext(state)), expected, JSON.stringify(state));
});

// Runs the three scripts that decide the language of a page, in the order the pages load them.
function openPage(pathname, { session, local, route = null, publicLoader = pathname !== '/premium' }) {
  const window = { VOZEN_I18N: { en: {}, pt: {}, fr: {} } };
  const context = {
    window, URL,
    location: { pathname, search: '', hash: '' },
    sessionStorage: storage(session),
    localStorage: storage(local),
    document: {
      currentScript: { src: 'https://vozen.org/js/i18n-public-loader-v1.js' },
      documentElement: { dataset: route ? { vozenLocale: route } : {}, getAttribute: () => null },
      querySelector: () => (publicLoader ? {} : null),
      body: { classList: { contains: name => pathname === '/premium' && name === 'page-premium' } },
    },
  };
  const slice = (file, from, to) => {
    const source = read(file);
    const start = source.indexOf(from);
    const end = source.indexOf(to, start);
    assert.ok(start > 0 && end > start, `${file}: ${from}`);
    return source.slice(start, end);
  };
  const nav = slice('site/js/global-nav-v1.js', '  const VISIT_LANG_KEY =', '  const tabTitle =')
    + slice('site/js/global-nav-v1.js', '  const navLocale = () => {', '  const navText =')
    + slice('site/js/global-nav-v1.js', '  const NAV_LANGUAGES = [', '  // Options stay lazy;')
    + slice('site/js/global-nav-v1.js', '  const readSession = ', '  const validToken =');
  const navLanguage = vm.runInNewContext(`(() => { ${nav}; return navLocale(); })()`, context);
  if (publicLoader) vm.runInNewContext(read('site/js/i18n-public-loader-v1.js'), context);
  const main = slice('site/js/main-v51.js', '  const IS_PREMIUM = ', '\n')
    + slice('site/js/main-v51.js', '  const LS_KEY = ', '  // Nome de uma língua')
    + slice('site/js/main-v51.js', '  const LANG_UI = [', '  // Options stay lazy;')
    + slice('site/js/main-v51.js', '  const LANG_META = ', '  // Sincroniza o dropdown');
  return { nav: navLanguage, main: vm.runInNewContext(`(() => { ${main}; return lang; })()`, context) };
}

test('a public page starts in English and leaves the saved language of the dashboards alone', () => {
  const session = {}, local = { 'vozen.lang': 'pt' };
  assert.deepEqual(openPage('/', { session, local }), { nav: 'en', main: 'en' });
  assert.deepEqual([session['vozen.visitLang'], local['vozen.lang']], ['en', 'pt']);
  // The account and the dashboards keep the saved choice.
  assert.deepEqual(openPage('/account/', { session, local, publicLoader: false }), { nav: 'pt', main: 'pt' });
  assert.deepEqual([session['vozen.visitLang'], local['vozen.lang']], ['en', 'pt']);
});

test('a visit that starts on the account keeps the language that page showed', () => {
  const session = {}, local = { 'vozen.lang': 'fr' };
  assert.deepEqual(openPage('/account/', { session, local, publicLoader: false }), { nav: 'fr', main: 'fr' });
  assert.deepEqual(openPage('/tts/', { session, local }), { nav: 'fr', main: 'fr' });
});

test('Premium starts in English and follows the language of the visit, not the saved one', () => {
  for (const [visit, expected] of [[undefined, 'en'], ['en', 'en'], ['fr', 'fr']]) {
    const session = visit ? { 'vozen.visitLang': visit } : {}, local = { 'vozen.lang': 'pt' };
    for (const pathname of ['/premium', '/tts/', '/premium']) {
      assert.deepEqual(openPage(pathname, { session, local }), { nav: expected, main: expected }, `${visit} ${pathname}`);
      assert.deepEqual([session['vozen.visitLang'], local['vozen.lang']], [expected, 'pt'], `${visit} ${pathname}`);
    }
  }
});

test('a translated address sets the language of the visit', () => {
  const session = { 'vozen.visitLang': 'fr' }, local = { 'vozen.lang': 'fr' };
  assert.deepEqual(openPage('/pt/tts/', { session, local, route: 'pt' }), { nav: 'pt', main: 'pt' });
  assert.equal(session['vozen.visitLang'], 'pt');
  assert.equal(openPage('/commands/', { session, local }).main, 'pt');
});

test('choosing another language on a translated address opens that language\'s address', async () => {
  const source = read('site/js/main-v51.js');
  const start = source.indexOf('    let choice = 0;');
  const choose = source.slice(start, source.indexOf('    btn.addEventListener("click"', start));
  assert.ok(start > 0 && choose.length > 0);
  for (const [routeLanguage, code, expected] of [
    ['pt', 'fr', ['go /fr/tts/']],
    ['pt', 'en', ['go /tts/']],
    ['pt', 'pt', ['apply pt']],
    ['tts', 'fr', ['apply fr']],
  ]) {
    const actions = [], session = {}, local = {};
    await vm.runInNewContext(`(async () => { ${choose}; await choose(code); })()`, {
      code, routeLanguage, DEFAULT_LANG: 'en', LS_KEY: 'vozen.lang', VISIT_LANG_KEY: 'vozen.visitLang',
      isSupportedLanguage: value => ['en', 'pt', 'fr'].includes(value),
      applyLang: value => actions.push(`apply ${value}`),
      sessionStorage: storage(session),
      localStorage: storage(local),
      window: {
        location: { assign: url => actions.push(`go ${url}`) },
        vozenLocalizedUrl: value => (value === 'en' ? '/tts/' : `/${value}/tts/`),
      },
    });
    assert.deepEqual(actions, expected, `${routeLanguage} to ${code}`);
    assert.deepEqual([session['vozen.visitLang'], local['vozen.lang']], [code, code]);
  }
});

test('a language choice is saved before its file loads and survives a failed load', async () => {
  const source = read('site/js/main-v51.js');
  const start = source.indexOf('    let choice = 0;');
  const choose = source.slice(start, source.indexOf('    btn.addEventListener("click"', start));
  assert.ok(start > 0 && choose.length > 0);
  for (const [outcome, applied] of [['resolve', 'fr'], ['reject', 'en']]) {
    const loads = [], actions = [], session = { 'vozen.visitLang': 'pt' }, local = { 'vozen.lang': 'pt' };
    const saved = () => [session['vozen.visitLang'], local['vozen.lang']];
    const pick = vm.runInNewContext(`(() => { ${choose}; return choose; })()`, {
      routeLanguage: 'tts', DEFAULT_LANG: 'en', LS_KEY: 'vozen.lang', VISIT_LANG_KEY: 'vozen.visitLang',
      isSupportedLanguage: value => ['en', 'pt', 'fr'].includes(value),
      applyLang: value => actions.push(value),
      sessionStorage: storage(session),
      localStorage: storage(local),
      window: { vozenLoadPublicLocale: () => new Promise((resolve, reject) => loads.push({ resolve, reject })) },
    });
    const done = pick('fr');
    assert.deepEqual([saved(), actions], [['fr', 'fr'], []], `${outcome}: still loading`);
    loads[0][outcome]();
    await done;
    assert.deepEqual([saved(), actions], [['fr', 'fr'], [applied]], outcome);
  }
});

test('every text another language has also exists in English, so going back to English changes it', () => {
  const window = { VOZEN_I18N: {}, dispatchEvent() {} };
  for (const file of ['i18n-v41', 'i18n-v42']) vm.runInNewContext(read(`site/js/${file}.js`), { window, CustomEvent: class {} });
  const { en, ...others } = window.VOZEN_I18N;
  assert.equal(Object.keys(others).length, 9);
  for (const [locale, messages] of Object.entries(others)) {
    assert.deepEqual(Object.keys(messages).filter(key => en[key] == null), [], locale);
  }
  const premium = read('site/premium.html');
  for (const key of ['ecosystem.status', 'foot.report']) assert.ok(premium.includes(`data-i18n="${key}">${en[key]}<`), key);
});

test('the Helper page says what Plus covers in every language', () => {
  for (const locale of ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    const note = catalogue(locale).messages['helper.landing.plusNote'];
    assert.match(note, /TTS.+Music/, locale);
    const page = read(locale === 'en' ? 'site/helper/index.html' : `site/${locale}/helper/index.html`);
    assert.ok(page.includes(`<p data-i18n="helper.landing.plusNote">${note}</p>`), locale);
  }
});

test('the Helper sample label is translated in every generated page', () => {
  const page = { route: 'helper', slug: 'helper/', source: 'helper/index.html', title: 'helper.landing.documentTitle', description: 'helper.landing.heroLede' };
  const source = read('site/helper/index.html');
  for (const locale of ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    const copy = catalogue(locale);
    const label = copy.messages['helper.landing.sceneExample'];
    assert.ok(label && label !== 'Example', locale);
    assert.ok(localize(source, { code: locale, html: locale }, page, copy).includes(`<span class="scene-example">${label}</span>`), locale);
  }
});
