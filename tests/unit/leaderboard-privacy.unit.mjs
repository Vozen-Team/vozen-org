import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => readFileSync(file, 'utf8');
const locales = ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'];
const catalogue = vm.createContext({ window: { dispatchEvent() {} }, CustomEvent: function () {} });
vm.runInContext(read('site/js/i18n-v42.js'), catalogue);
const dictionaries = catalogue.window.VOZEN_I18N;
const layout = JSON.parse(read('apps/helper-panel/src/feature-layouts/leaderboard.json'));

test('every mention of /leaderboard-privacy uses the option that the Helper registers', () => {
  const registered = JSON.stringify(JSON.parse(read('tests/fixtures/command-registration.json')));
  assert.match(registered, /"\/leaderboard-privacy":\[\["show",true\]\]/);
  for (const file of [
    'site/js/i18n-v42.js', 'apps/helper-panel/src/App.tsx', 'apps/helper-panel/src/feature-demo.ts',
    'apps/helper-panel/src/helper-components-copy.json', 'apps/helper-panel/src/helper-components-source.json',
    'apps/helper-panel/src/feature-layouts/leaderboard.json', 'tools/generate-starboard-demo.mjs',
  ]) {
    const options = [...read(file).matchAll(/\/leaderboard-privacy (\w+):/g)].map(([, option]) => option);
    assert.ok(options.length, file);
    assert.deepEqual([...new Set(options)], ['show'], file);
  }
});

test('the panel says in every language that members appear only after they choose to', () => {
  // The panel finds a translation by its English sentence.
  const app = read('apps/helper-panel/src/App.tsx');
  for (const key of ['helper.leaderboardIntro', 'helper.noXpData']) {
    assert.ok(app.includes(`helperText('${dictionaries.en[key]}')`), key);
    assert.equal(new Set(locales.map(locale => dictionaries[locale][key])).size, locales.length, key);
  }
  for (const locale of locales) {
    assert.ok(dictionaries[locale]['helper.noXpData'].includes('/leaderboard-privacy show: True'), locale);
  }
  for (const key of ['intro', 'cmdPrivacy']) assert.equal(new Set(locales.map(locale => layout.copy[locale][key])).size, locales.length, key);
  assert.match(layout.copy.en.intro, /only lists members who chose to appear/);
  assert.match(layout.copy.en.cmdPrivacy, /stays hidden until you turn it on/);
});

test('the panel says in every language that /economy-top lists only members who chose to appear', () => {
  const { copy } = JSON.parse(read('apps/helper-panel/src/feature-layouts/economy.json'));
  const chosen = {
    en: 'members who chose to appear', pt: 'que escolheram aparecer', fr: "qui ont choisi d'apparaître", es: 'que eligieron aparecer',
    de: 'die angezeigt werden möchten', tr: 'Görünmeyi seçen', ar: 'اختاروا الظهور', zh: '選擇顯示的成員', ru: 'кто решил появиться', ko: '표시되기로 선택한 멤버',
  };
  assert.deepEqual(Object.keys(copy).sort(), [...locales].sort());
  for (const locale of locales) assert.ok(copy[locale].cmdTop.includes(chosen[locale]), locale);
});
