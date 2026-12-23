import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {parse} from 'parse5';

const locales = ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'];
const catalogue = locale => JSON.parse(fs.readFileSync(`tools/i18n-marketing-src/${locale}.json`, 'utf8')).messages;
const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value;
const clean = value => value.trim().replace(/\s+/g, ' ');
const text = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(text).join('');
const find = (node, matches) => matches(node) ? node : (node.childNodes || []).map(child => find(child, matches)).find(Boolean);
const main = find(parse(fs.readFileSync('site/music/index.html', 'utf8')), node => attr(node, 'id') === 'music');

test('every text of the Music page has a translation in every language', () => {
  const english = catalogue('en');
  const used = [];
  const unmarked = [];
  const visit = (node, translated) => {
    if (['script', 'style', 'svg'].includes(node.tagName)) return;
    const key = attr(node, 'data-i18n');
    if (key) used.push([key, clean(text(node)), find(node, child => child.tagName === 'code')]);
    for (const name of ['aria-label', 'title']) {
      if (!attr(node, name)) continue;
      const marker = attr(node, `data-i18n-${name}`);
      if (marker) used.push([marker, attr(node, name)]);
      else unmarked.push(attr(node, name));
    }
    if (node.nodeName === '#text' && !translated && clean(node.value).split(' ').length >= 3) unmarked.push(clean(node.value));
    for (const child of node.childNodes || []) visit(child, translated || Boolean(key));
  };
  visit(main, false);
  assert.deepEqual(unmarked.filter(value => !['Music + TTS.', 'Drum & Bass', '0:00 / 0:18'].includes(value)), []);
  assert.ok(used.length > 150);
  for (const [key, value] of used) assert.equal(english[key], value, key);
  for (const locale of locales) {
    const messages = catalogue(locale);
    for (const [key, value, code] of used) {
      assert.ok(messages[key]?.trim(), `${locale} ${key}`);
      if (code) assert.ok(messages[key].includes(text(code)), `${locale} ${key} keeps its command`);
      if (value.split(' ').length >= 3 && key !== 'price.pro.pitchMusic') assert.notEqual(messages[key], value, `${locale} ${key}`);
    }
  }
});

test('the display font subset is cut from the translated Music headline', () => {
  const headline = find(main, node => attr(node, 'id') === 'music-title');
  const keys = headline.childNodes.map(node => attr(node, 'data-i18n')).filter(Boolean);
  assert.equal(keys.length, 2);
  const tool = fs.readFileSync('tools/build-critical-font.mjs', 'utf8');
  const titleKeys = tool.slice(tool.indexOf('const titleKeys = ['), tool.indexOf('];'));
  for (const key of keys) assert.ok(titleKeys.includes(`'${key}'`), key);
});

test('the Music page changes language on the spot and keeps commands in their own element', () => {
  const script = fs.readFileSync('site/js/music-preview-v1.js', 'utf8');
  const start = script.indexOf('  // Commands stay in their own <code>'), end = script.indexOf('  const plans =', start);
  assert.ok(start > 0 && end > start);
  const code = {textContent: '/play'};
  const item = {dataset: {i18n: 'music.startWithPlay'}, textContent: 'Start a station with /play', querySelector: () => code, replaceChildren(...parts) { this.parts = parts; }};
  const title = {dataset: {i18n: 'music.startTitle'}, textContent: 'Start in three steps', querySelector: () => null};
  const table = {label: 'Included', getAttribute: () => 'helper.landing.included', setAttribute(_name, value) { this.label = value; }};
  const page = {}, content = {}, listeners = {};
  let refreshed = 0;
  const window = {VOZEN_I18N: {}, addEventListener: (name, run) => { listeners[name] = run; }};
  let locale = 'ar';
  const context = vm.createContext({
    window, language: () => locale, labelRotation: () => refreshed++, update: () => refreshed++,
    document: {title: 'Vozen Music', documentElement: page, getElementById: () => content,
      querySelectorAll: selector => selector === '[data-i18n]' ? [item, title] : selector === '[data-i18n-aria-label]' ? [table] : []},
  });
  vm.runInContext(script.slice(start, end), context);
  assert.equal(title.textContent, 'Start in three steps', 'the page waits for the texts of the chosen language');

  for (locale of ['ar', 'pt']) {
    const messages = window.VOZEN_I18N[locale] = catalogue(locale);
    item.textContent = '';
    listeners['vozen:i18nready']();
    assert.equal(title.textContent, messages['music.startTitle']);
    assert.equal(table.label, messages['helper.landing.included']);
    assert.ok(item.parts.includes(code));
    assert.equal(item.parts.map(part => part.textContent ?? part).join(''), messages['music.startWithPlay']);
    for (const element of [page, content]) assert.deepEqual({...element}, locale === 'ar' ? {lang: 'ar', dir: 'rtl'} : {lang: 'pt-PT', dir: 'ltr'});
  }
  assert.equal(refreshed, 4);
  assert.equal(typeof listeners['vozen:languagechange'], 'function');
});
