import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => fs.readFileSync(file, 'utf8');
const locales = ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'];
const page = vm.createContext({ window: { dispatchEvent() {} }, CustomEvent: function () {} });
for (const file of ['i18n-v41.js', 'i18n-v42.js']) vm.runInContext(read(`site/js/${file}`), page);
const dictionaries = page.window.VOZEN_I18N;
const placeholders = text => [...text.matchAll(/\{\w+\}/g)].map(([name]) => name).sort().join(' ');
// Shows a sentence with a sample name in braces; nothing is filled in, so the word is translated.
const sampleSentence = 'dashboard.d_xsaid';

test('every TTS dashboard text exists in every language with its placeholders', () => {
  const keys = Object.keys(dictionaries.en).filter(key => key.startsWith('dashboard.'));
  assert.ok(keys.length > 150);
  const problems = locales.flatMap(locale => keys
    .filter(key => !dictionaries[locale][key] || key !== sampleSentence && placeholders(dictionaries[locale][key]) !== placeholders(dictionaries.en[key]))
    .map(key => `${locale} ${key}`));
  assert.deepEqual(problems, []);
});

test('every text the TTS dashboard asks for exists', () => {
  const script = read('site/js/dashboard-v8.js');
  const asked = new Set([...script.matchAll(/"(dashboard\.\w+)"/g)].map(([, key]) => key).filter(key => !key.endsWith('_')));
  const sections = vm.runInNewContext(`(${script.match(/var SETTINGS_SECTIONS = (\{.*?\});/)[1]})`);
  for (const [id, title] of Object.entries(sections)) asked.add(`dashboard.${title}`).add(`dashboard.settingsHint_${id}`);
  assert.ok(asked.size > 80);
  assert.deepEqual([...asked].filter(key => !dictionaries.en[key]), []);
});

test('the refusal of a paid option names the mark that the lists use', () => {
  for (const locale of ['en', ...locales]) {
    const { 'dashboard.profilePremium': refusal, 'dashboard.paid': mark } = dictionaries[locale];
    assert.ok(refusal?.includes(mark), locale);
  }
});
