import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as parse5 from 'parse5';

const read = file => readFileSync(file, 'utf8');
const messages = locale => JSON.parse(read(`tools/i18n-marketing-src/${locale}.json`)).messages;

// Runs the commands page script over a minimal page and returns what it renders.
function commandsPage() {
  const element = (properties = {}) => ({
    dataset: {}, listeners: {}, innerHTML: '', textContent: '', value: '',
    classList: { add() {}, toggle() {} },
    addEventListener(type, listener) { this.listeners[type] = listener; },
    setAttribute() {}, removeAttribute() {}, toggleAttribute() {}, insertAdjacentHTML() {},
    querySelectorAll: () => [],
    ...properties,
  });
  const byId = {}, windowListeners = {};
  const products = ['tts', 'music', 'helper'].map(commandProduct => element({ dataset: { commandProduct } }));
  const legend = ['Free', 'Premium', 'Admin'].map(textContent => element({ textContent }));
  const dataset = { vozenLocale: 'en' };
  vm.runInNewContext(read('site/js/commands-v1.js'), {
    sessionStorage: { getItem: () => null },
    document: {
      documentElement: { dataset },
      body: element(),
      getElementById: id => (byId[id] ||= element()),
      querySelector: selector => (selector === '[data-command-simple]' ? element() : null),
      querySelectorAll: selector => (selector === '[data-command-product]' ? products
        : selector === '.commands-legend .command-tag' ? legend : []),
      addEventListener() {},
    },
    window: {
      VOZEN_I18N: Object.fromEntries(['en', 'pt', 'fr', 'ar'].map(locale => [locale, messages(locale)])),
      addEventListener: (type, listener) => { windowListeners[type] = listener; },
    },
  });
  const find = (node, matches) => (matches(node) ? node
    : (node.childNodes || []).reduce((found, child) => found || find(child, matches), null));
  const attributes = node => Object.fromEntries((node.attrs || []).map(({ name, value }) => [name, value]));
  const text = node => node.value ?? (node.childNodes || []).map(text).join('');
  return {
    legend: () => legend.map(tag => tag.textContent),
    choose(locale) { dataset.vozenLocale = locale; windowListeners['vozen:languagechange'](); },
    open: product => products.find(button => button.dataset.commandProduct === product).listeners.click(),
    rows() {
      const list = parse5.parseFragment(byId.commandGroups.innerHTML);
      const rows = {};
      find(list, node => {
        if (attributes(node).class !== 'command-row') return false;
        const part = matches => {
          const found = find(node, matches);
          return found && { text: text(found), lang: attributes(found).lang, dir: attributes(found).dir };
        };
        rows[text(find(node, child => child.tagName === 'code')).split(' <')[0]] = {
          description: part(child => child.tagName === 'p'),
          usage: part(child => attributes(child).class === 'command-row__usage'),
          access: attributes(find(node, child => /^command-tag /.test(attributes(child).class))).title,
          title: text(find(node, child => child.tagName === 'code')),
          syntax: text(find(node, child => child.tagName === 'ul') || {}),
        };
        return false;
      });
      return rows;
    },
  };
}

test('every language says what each command does instead of repeating a sentence per category', () => {
  const page = commandsPage();
  for (const product of ['tts', 'music', 'helper']) {
    page.choose('en');
    page.open(product);
    const english = page.rows();
    assert.ok(Object.keys(english).length > 20, product);
    assert.ok(Object.values(english).every(row => !row.description.lang && !row.usage?.lang), product);
    for (const locale of ['pt', 'ar']) {
      page.choose(locale);
      const translated = page.rows();
      for (const [name, row] of Object.entries(english)) {
        assert.deepEqual(translated[name].description, { text: row.description.text, lang: 'en', dir: 'ltr' }, `${locale} ${name}`);
      }
    }
  }
  const rows = page.rows();
  assert.notEqual(rows['/ban'].description.text, rows['/purge'].description.text);
});

test('option notes use the translation when there is one and the marked English text otherwise', () => {
  const page = commandsPage();
  page.open('music');
  page.choose('pt');
  let rows = page.rows();
  assert.match(rows['/skip'].usage.text, /votação por maioria/);
  assert.equal(rows['/skip'].usage.lang, undefined);
  assert.deepEqual(rows['/sleep'].usage, { text: 'minutes (1–720) · cancel', lang: 'en', dir: 'ltr' });
  page.choose('ar');
  rows = page.rows();
  assert.equal(rows['/skip'].usage.lang, undefined);
  assert.match(rows['/premium'].usage.text, /^Follow the private link/);
  assert.deepEqual([rows['/premium'].usage.lang, rows['/premium'].usage.dir], ['en', 'ltr']);
  assert.equal(rows['/pause'].usage, null);
});

test('/softban says which messages it deletes, also on the page without JavaScript', () => {
  const page = commandsPage();
  const english = "Deletes the member's messages from the last 24 hours";
  page.open('helper');
  assert.equal(page.rows()['/softban'].usage.text, english);
  page.choose('pt');
  assert.equal(page.rows()['/softban'].usage.text, 'Apaga as mensagens do membro das últimas 24 horas');
  assert.ok(read('site/commands/index.html').includes(`<span class="command-row__usage">${english}</span>`));
});

test('Helper descriptions and staff permissions match the registered commands', () => {
  const page = commandsPage();
  page.open('helper');
  const rows = page.rows();
  const generated = read('site/commands/index.html');
  for (const { name, description, permission } of JSON.parse(read('tests/fixtures/command-registration.json')).helper.commands) {
    const row = rows[`/${name}`];
    assert.equal(row.description.text, description, name);
    assert.ok(generated.includes(`<p>${description}</p>`), name);
    if (permission) {
      const readable = permission.toLowerCase().replaceAll('_', ' ').replace('manage guild', 'manage server');
      assert.equal(row.access, `Free plan. Requires ${readable} or Administrator.`, name);
      assert.ok(generated.includes(`title="${row.access}"`), name);
    }
  }
  assert.equal(rows['/temp-channel'].description.text, 'Set up the Creator Channel for temporary voice rooms');
  for (const name of ['/quarantine', '/unquarantine']) assert.match(rows[name].access, /moderate members and manage roles/);
});

test('Helper names, subcommands and arguments match the registered commands, also without JavaScript', () => {
  const page = commandsPage();
  page.open('helper');
  const rows = page.rows();
  const generated = read('site/commands/index.html').split('<section id="catalogue-helper"')[1];
  const argument = ([name, required]) => (required ? ` <${name}>` : ` [${name}]`);
  const escape = value => value.replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  for (const { name, requiredOptions = [], optionSyntax } of JSON.parse(read('tests/fixtures/command-registration.json')).helper.commands) {
    const root = `/${name}`;
    const title = root + requiredOptions.map(option => ` <${option}>`).join('');
    const syntax = Object.entries(optionSyntax)
      .filter(([path, options]) => path !== root || options.some(([, required]) => !required))
      .map(([path, options]) => path + options.map(argument).join(''));
    assert.equal(rows[root].title, title);
    assert.equal(rows[root].syntax, syntax.join(''), name);
    assert.ok(generated.includes(`<code>${escape(title)}</code>`), name);
    for (const line of syntax) assert.ok(generated.includes(`<samp dir="ltr">${escape(line)}</samp>`), line);
  }
  assert.equal(rows['/leaderboard-privacy'].title, '/leaderboard-privacy <show>');
  page.choose('pt');
  assert.equal(page.rows()['/privacy'].usage.text, 'data · erase · welcome-dms · delete-tag · delete-suggestion');
});

test('the legend follows every language change', () => {
  const page = commandsPage();
  assert.deepEqual(page.legend(), ['Free', 'Premium', 'Admin']);
  for (const locale of ['pt', 'fr', 'en']) {
    page.choose(locale);
    const copy = messages(locale);
    assert.deepEqual(page.legend(), ['commands.freeTag', 'commands.premiumTag', 'commands.adminTag'].map(key => copy[key]), locale);
  }
});
