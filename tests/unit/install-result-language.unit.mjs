import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as parse5 from 'parse5';

const read = file => readFileSync(file, 'utf8');
const script = read('site/js/install-result-v1.js');
const page = parse5.parse(read('site/dashboard/index.html'));
const loaded = {};
vm.runInNewContext(read('site/js/install-result-i18n-v1.js'), { window: loaded });
const { locales, text } = loaded.VOZEN_INSTALL_TEXT;

// The few DOM calls the page script makes, over the real markup of the page.
function dom(root) {
  const elements = [];
  const wrap = node => {
    const attributes = Object.fromEntries((node.attrs || []).map(({ name, value }) => [name, value]));
    const element = {
      tagName: node.tagName.toUpperCase(),
      nodes: [],
      get children() { return this.nodes.filter(child => typeof child !== 'string'); },
      get textContent() { return this.nodes.map(child => (typeof child === 'string' ? child : child.textContent)).join(''); },
      set textContent(value) { this.nodes = [value]; },
      getAttribute: name => attributes[name] ?? null,
      setAttribute: (name, value) => { attributes[name] = String(value); },
      replaceChildren(...children) { this.nodes = children; },
    };
    elements.push(element);
    element.nodes = (node.childNodes || [])
      .filter(child => child.nodeName === '#text' || child.tagName)
      .map(child => (child.nodeName === '#text' ? child.value : wrap(child)));
    return element;
  };
  wrap(root.childNodes.find(node => node.tagName === 'html').childNodes.find(node => node.tagName === 'body'));
  return elements;
}

function open(outcome, visit) {
  const elements = dom(page);
  const body = elements[0];
  const document = {
    documentElement: { lang: 'en' },
    getElementById: id => elements.find(element => element.getAttribute('id') === id),
    querySelectorAll: selector => elements.filter(element => (selector === 'body *' ? element !== body
      : selector.startsWith('a[href=') ? element.getAttribute('href') === '/tts/'
        : element.getAttribute('data-install-outcome'))),
  };
  vm.runInNewContext(script, {
    Set, URLSearchParams, document,
    window: {
      ...loaded,
      location: { search: `?installed=${outcome === 'installed' ? 1 : 0}&install=${outcome}`, replace: assert.fail },
      get sessionStorage() {
        if (visit === null) throw new Error('storage blocked');
        return { getItem: key => (key === 'vozen.visitLang' ? visit : null) };
      },
    },
  });
  return { document, elements, title: document.getElementById('install-title').textContent };
}

test('every text of the install result page is translated in every site language', () => {
  const missing = [];
  const need = english => {
    const translations = text[english];
    if (!translations || translations.length !== locales.length || translations.some(value => !value)) missing.push(english);
  };
  for (const element of dom(page)) {
    const label = element.getAttribute('aria-label');
    if (label) need(label);
    // The script writes the title; the name of the product and the commands stay as they are.
    if (['SCRIPT', 'NOSCRIPT', 'CODE'].includes(element.tagName) || element.getAttribute('id') === 'install-title') continue;
    if (element.children.some(child => child.tagName !== 'CODE')) continue;
    const english = element.textContent.trim().replace(/\s+/g, ' ');
    if (english && !/^(?:\d+|TTS|Vozen)$/.test(english)) need(english);
  }
  for (const [, title] of script.match(/var titles = \{([\s\S]*?)\n\s*\};/)[1].matchAll(/: "([^"]+)"/g)) need(title);
  assert.deepEqual(missing, []);
});

test('the install result page follows the language of the visit', () => {
  for (const visit of [undefined, null, 'en', 'xx']) {
    const { document, elements, title } = open('installed', visit);
    assert.equal(title, 'Vozen TTS is in your server');
    assert.equal(document.documentElement.lang, 'en');
    assert.ok(elements.some(element => element.textContent === 'Privacy'));
  }

  const portuguese = open('installed', 'pt');
  assert.equal(portuguese.title, 'O Vozen TTS está no teu servidor');
  assert.equal(portuguese.document.title, 'O Vozen TTS está no teu servidor — Vozen');
  assert.equal(portuguese.document.documentElement.lang, 'pt-PT');
  assert.equal(portuguese.document.documentElement.dir, 'ltr');
  assert.ok(portuguese.elements.some(element => element.textContent === 'Privacidade'));
  const back = portuguese.elements.find(element => element.textContent === 'Voltar ao Vozen TTS');
  assert.equal(back.getAttribute('href'), '/pt/tts/');

  const arabic = open('cancelled', 'ar');
  assert.equal(arabic.document.documentElement.dir, 'rtl');
  assert.equal(open('cancelled', 'zh').document.documentElement.lang, 'zh-Hant');
});

test('a translated step keeps the command in its own element', () => {
  for (const [visit, expected] of [['de', 'Führe /setup aus'], ['tr', '/setup komutunu çalıştırın']]) {
    const step = open('installed', visit).elements.find(element => element.textContent === expected);
    assert.ok(step, visit);
    assert.deepEqual(step.children.map(code => [code.tagName, code.textContent, code.getAttribute('dir')]), [['CODE', '/setup', 'ltr']]);
  }
});
