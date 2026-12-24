import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import test from 'node:test';
import {parse} from 'parse5';

const locales = ['en','pt','fr','es','de','tr','ar','zh','ru','ko'];
const source = locale => JSON.parse(readFileSync(`tools/i18n-marketing-src/${locale}.json`,'utf8'));
const oldCount = /(?<![\d.,])(?:35|38)(?![\d%]|[.,]\d)/;

// Everything a visitor or a search engine reads: text, descriptions, counters and structured data.
function published(html) {
  const values = [];
  const visit = node => {
    const attrs = Object.fromEntries((node.attrs || []).map(({name,value}) => [name,value]));
    if (['svg','style'].includes(node.tagName)) return;
    if (node.tagName === 'script' && attrs.type !== 'application/ld+json') return;
    if (node.nodeName === '#text') values.push(node.value);
    for (const name of ['content','alt','title','aria-label','data-to']) {
      if (attrs[name] && attrs.name !== 'viewport') values.push(attrs[name]);
    }
    for (const child of node.childNodes || []) visit(child);
  };
  visit(parse(html));
  return values;
}

test('no page or translation source still advertises 38 voices or 35 languages', () => {
  // The other translated entry pages are generated from these files.
  const htmlIn = folder => readdirSync(folder, {recursive:true}).filter(name => name.endsWith('.html')).map(name => `${folder}/${name}`);
  const pages = [
    ...readdirSync('site').filter(name => name.endsWith('.html')).map(name => `site/${name}`),
    ...['site/tts','site/helper','site/music','site/commands','site/guides','site/pt/guides'].flatMap(htmlIn),
  ];
  assert.ok(pages.length > 10);
  for (const page of pages) {
    assert.deepEqual(published(readFileSync(page,'utf8')).filter(text => oldCount.test(text)), [], page);
  }
  for (const locale of locales) {
    const {messages, faq, helperFaq} = source(locale);
    const texts = [...Object.values(messages), ...faq.flat(), ...helperFaq.flat()];
    assert.deepEqual(texts.filter(text => oldCount.test(text)), [], locale);
  }
  for (const file of ['i18n-v41.js','i18n-v42.js','i18n-marketing-v1.js','premium-preview-v1.js']) {
    assert.doesNotMatch(readFileSync(`site/js/${file}`,'utf8'), oldCount, file);
  }
});

test('voices and languages are advertised with rounded numbers in every language', () => {
  for (const locale of locales) {
    const {messages} = source(locale);
    assert.match(messages['price.m.1'], /50.*Piper|Piper.*50/, locale);
    assert.match(messages['price.m.2'], /65/, locale);
    assert.match(messages['tts.documentTitle'], /65.*50/, locale);
  }
  const page = readFileSync('site/tts/index.html','utf8');
  assert.match(page, /data-to="65" data-suffix="\+"/);
  assert.match(page, /data-to="50" data-suffix="\+"/);
  assert.match(readFileSync('site/js/main-v51.js','utf8'), /const suffix = el\.dataset\.suffix/);
});

test('the voice picker shows voices that exist, with the right flag', () => {
  for (const page of ['site/tts/index.html','site/tts.html']) {
    const html = readFileSync(page,'utf8');
    assert.match(html, /<span>🇧🇷<\/span> Portuguese <b>— Faber<\/b>/, page);
    assert.match(html, /Japanese <b>— Google<\/b>/, page);
    assert.doesNotMatch(html, /Nanami/, page);
  }
});
