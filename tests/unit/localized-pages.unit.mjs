import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { parse } from 'parse5';

import {
  buildLocalizedPages,
  faqEntities,
  localize,
  translationMap,
  untranslatedSentences,
  comparableLocalizedHtml,
} from '../../tools/build-localized-pages.mjs';
import { baseFragmentLinks } from '../../tools/site-meta-utils.mjs';

const readCatalogue = (locale) => JSON.parse(
  fs.readFileSync(path.resolve('tools', 'i18n-marketing-src', `${locale}.json`), 'utf8'),
);

test('all 27 translated entry pages retain the English layout elements and classes', () => {
  const layout = html => {
    const nodes = [];
    const visit = node => {
      if (node.tagName) {
        nodes.push([node.tagName, node.attrs?.find(attr => attr.name === 'class')?.value || '']);
        if (node.attrs?.some(attr => attr.name === 'data-prerender-fragment')) return;
      }
      for (const child of node.childNodes || []) visit(child);
    };
    const document = parse(html);
    const body = document.childNodes.find(node => node.tagName === 'html').childNodes.find(node => node.tagName === 'body');
    visit(body);
    return nodes;
  };
  for (const route of ['', 'tts/', 'helper/']) {
    const expected = layout(fs.readFileSync(`site/${route}index.html`, 'utf8'));
    for (const locale of ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
      assert.deepEqual(layout(fs.readFileSync(`site/${locale}/${route}index.html`, 'utf8')), expected, `${locale}/${route}`);
    }
  }
});

test('every public locale has the same message keys as English', () => {
  const english = readCatalogue('en').messages;
  const placeholders = text => (text.match(/\{\w+\}/g) || []).sort();
  for (const locale of ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    const { messages } = readCatalogue(locale);
    assert.deepEqual(Object.keys(english).filter(key => !(key in messages)), [], `${locale} misses keys`);
    assert.deepEqual(Object.keys(messages).filter(key => !(key in english)), [], `${locale} has extra keys`);
    for (const [key, text] of Object.entries(english).filter(([key]) => key.startsWith('status.'))) {
      assert.deepEqual(placeholders(messages[key]), placeholders(text), `${locale} ${key}`);
    }
  }
});

test('the translation build stops and names a key that a language does not have', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vozen-i18n-'));
  try {
    const sources = path.join(root, 'tools', 'i18n-marketing-src');
    fs.cpSync(path.resolve('tools', 'i18n-marketing-src'), sources, { recursive: true });
    fs.copyFileSync(path.resolve('tools', 'build-marketing-i18n.mjs'), path.join(root, 'tools', 'build-marketing-i18n.mjs'));
    const french = readCatalogue('fr');
    delete french.messages['status.refresh'];
    french.messages['status.obsolete'] = 'Ancien';
    fs.writeFileSync(path.join(sources, 'fr.json'), JSON.stringify(french));
    const result = spawnSync(process.execPath, [path.join(root, 'tools', 'build-marketing-i18n.mjs')], { encoding: 'utf8', windowsHide: true });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /fr\.json does not have the same messages as en\.json; missing: status\.refresh; extra: status\.obsolete/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('localized source checks ignore rendered fragments but still detect authored copy changes', () => {
  const source = '<html><body><h1>Original</h1><div data-prerender-fragment="faq">English FAQ</div></body></html>';
  assert.equal(comparableLocalizedHtml(source), comparableLocalizedHtml(source.replace('English FAQ', 'Translated FAQ')));
  assert.notEqual(comparableLocalizedHtml(source), comparableLocalizedHtml(source.replace('Original', 'Incorrect')));
});

const helperPage = {
  route: 'helper',
  slug: 'helper/',
  source: 'helper/index.html',
  title: 'helper.landing.documentTitle',
  description: 'helper.landing.heroLede',
};

test('localized navigation is correct before the scripts run', () => {
  const source = fs.readFileSync('site/helper/index.html', 'utf8');
  const catalogue = readCatalogue('pt');
  const html = localize(source, { code: 'pt', html: 'pt-PT' }, helperPage, catalogue);
  assert.match(html, /id="langBtnFlag"><img[^>]+src="\/assets\/flags-v2\/pt\.svg"/);
  assert.match(html, /id="langBtnName">Português</);
  assert.ok(html.includes(`data-i18n="ecosystem.status">${catalogue.messages['ecosystem.status']}</a>`));
});

test('skip links stay on their own page although a base tag is set', () => {
  const find = (node, matches) => matches(node) ? node : (node.childNodes || []).map((child) => find(child, matches)).find(Boolean);
  const attribute = (node, name) => node?.attrs?.find((item) => item.name === name)?.value;
  const skipLink = (html) => find(parse(html), (node) => /(?:^| )(?:skip-link|eco-skip)(?: |$)/.test(attribute(node, 'class')));
  const page = (file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  for (const [file, href] of [['site/tts/index.html', '/tts/#hero'], ['site/helper/index.html', '/helper/#helper'], ['site/account/index.html', '/account/#account']]) {
    const html = page(file);
    assert.equal(attribute(skipLink(html), 'href'), href);
    const target = find(parse(html), (node) => attribute(node, 'id') === href.split('#')[1]);
    assert.equal(attribute(target, 'tabindex'), '-1', `${file}: the target can receive the focus`);
    assert.deepEqual(baseFragmentLinks(html), []);
  }
  for (const [route, href] of [['tts', '/pt/tts/#hero'], ['helper', '/pt/helper/#helper']]) {
    const html = localize(page(`site/${route}/index.html`), { code: 'pt', html: 'pt-PT' }, { ...helperPage, route }, readCatalogue('pt'));
    assert.equal(attribute(skipLink(html), 'href'), href);
  }
  assert.deepEqual(baseFragmentLinks('<base href="../"><a class="skip" href="#main">Skip</a><use href="#icon"></use>'), ['#main']);
  assert.deepEqual(baseFragmentLinks('<a href="#main">Skip</a>'), []);
});

test('translated pages keep no English sentence', () => {
  const pages = [
    { route: 'home', slug: '', source: 'index.html', title: 'home.documentTitle', description: 'home.heroLead' },
    { route: 'tts', slug: 'tts/', source: 'tts/index.html', title: 'tts.documentTitle', description: 'hero.sub' },
    helperPage,
  ];
  for (const page of pages) {
    const source = fs.readFileSync(path.resolve('site', page.source), 'utf8');
    for (const code of ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
      const html = localize(source, { code, html: code }, page, readCatalogue(code));
      assert.deepEqual(untranslatedSentences(source, html), [], `${code}/${page.slug}`);
    }
  }
  const english = '<p>One plain sentence.</p><button aria-label="Open the main menu"></button><b>TTS + Music + Helper</b><p hidden>Not shown to anyone.</p>';
  assert.deepEqual(untranslatedSentences(english, english), ['One plain sentence.', 'Open the main menu']);
});

test('the Helper questions follow the language menu in every language', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vozen-i18n-'));
  try {
    const loader = 'site/js/i18n-public-loader-v1.js';
    fs.cpSync(path.resolve('tools', 'i18n-marketing-src'), path.join(root, 'tools', 'i18n-marketing-src'), { recursive: true });
    fs.copyFileSync(path.resolve('tools', 'build-marketing-i18n.mjs'), path.join(root, 'tools', 'build-marketing-i18n.mjs'));
    fs.mkdirSync(path.join(root, 'site', 'js'), { recursive: true });
    fs.copyFileSync(path.resolve(loader), path.join(root, loader));
    const result = spawnSync(process.execPath, [path.join(root, 'tools', 'build-marketing-i18n.mjs')], { encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, result.stderr);
    const source = fs.readFileSync(path.resolve('site', 'helper', 'index.html'), 'utf8');
    for (const locale of ['en', 'pt', 'ko']) {
      const window = { dispatchEvent() {} };
      vm.runInNewContext(fs.readFileSync(path.join(root, 'site', 'js', 'i18n-public', `${locale}.js`), 'utf8'), { window, CustomEvent: class {} });
      readCatalogue(locale).helperFaq.forEach(([question, answer], index) => {
        const key = `helper.landing.faq.${index + 1}`;
        assert.ok(source.includes(`data-i18n="${key}.q"`) && source.includes(`data-i18n="${key}.a"`), key);
        assert.equal(window.VOZEN_I18N[locale][`${key}.q`], question);
        assert.equal(window.VOZEN_I18N[locale][`${key}.a`], answer);
      });
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('translation map includes visible copy and FAQ pairs', () => {
  const catalogue = readCatalogue('pt');
  const translations = translationMap(catalogue);

  assert.equal(translations.get('Moderation, tickets and community. One bot.'), 'Moderação, tickets e comunidade. Um só bot.');
  assert.equal(translations.get('How do I set up private tickets?'), 'Como configuro tickets privados?');
  assert.equal(translations.has('Vozen'), false);
});

test('FAQ entities produce valid Question and Answer objects', () => {
  const entries = [['Question?', 'Answer.']];

  assert.deepEqual(faqEntities(entries), [{
    '@type': 'Question',
    name: 'Question?',
    acceptedAnswer: { '@type': 'Answer', text: 'Answer.' },
  }]);
});

test('Helper localization is static, indexable, complete, and aligned with its schema', () => {
  const source = fs.readFileSync(path.resolve('site', 'helper', 'index.html'), 'utf8');
  const catalogue = readCatalogue('pt');
  const html = localize(source, { code: 'pt', html: 'pt-PT' }, helperPage, catalogue);

  assert.match(html, /<html[^>]+lang="pt-PT"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/vozen\.org\/pt\/helper\/">/);
  assert.match(html, /O teu servidor\./);
  assert.match(html, /data-helper-cards/);
  assert.ok(html.includes(catalogue.helperFaq[0][0]));
  assert.match(html, /class="helper-hero__lede"[^>]*>Moderação, tickets e comunidade\. Um só bot\./);

  const structured = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]));
  const application = structured.find((entry) => entry['@type'] === 'SoftwareApplication');
  const faq = structured.find((entry) => entry['@type'] === 'FAQPage');
  assert.equal(application.url, 'https://vozen.org/pt/helper/');
  assert.equal(application.inLanguage, 'pt-PT');
  assert.equal(application.description, catalogue.messages['helper.landing.heroLede']);
  assert.equal(faq.inLanguage, 'pt-PT');
  assert.equal(faq.mainEntity.length, catalogue.helperFaq.length);
  assert.equal(faq.mainEntity[0].name, catalogue.helperFaq[0][0]);
});

test('Arabic localization sets the document direction', () => {
  const source = fs.readFileSync(path.resolve('site', 'helper', 'index.html'), 'utf8');
  const html = localize(source, { code: 'ar', html: 'ar' }, helperPage, readCatalogue('ar'));

  assert.match(html, /<html[^>]+dir="rtl"/);
  assert.ok(html.includes('كيف أُعدّ تذاكر الدعم الخاصة؟'));
});

test('the checked build covers every generated locale route', () => {
  assert.deepEqual(buildLocalizedPages({ onlyCheck: true }), {
    localeCount: 10,
    pageCount: 3,
    generatedCount: 27,
  });
});
