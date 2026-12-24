import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { parse } from 'parse5';
import { minifyAsset } from '../../tools/build-public-artifact.mjs';

const policy = readFileSync(new URL('../../site/privacy.html', import.meta.url), 'utf8');
const attr = (node, name) => node.attrs?.find((entry) => entry.name === name)?.value;
function find(node, predicate) {
  if (predicate(node)) return node;
  for (const child of node.childNodes || []) {
    const result = find(child, predicate);
    if (result) return result;
  }
}
const text = (node) => (node?.nodeName === '#text' ? node.value : (node?.childNodes || []).map(text).join(' ')).replace(/\s+/g, ' ').trim();
function section(document, number) {
  const body = find(document, (node) => attr(node, 'class') === 'legal__body');
  let active = false;
  const nodes = [];
  for (const node of body.childNodes) {
    if (node.tagName === 'h2') {
      if (active) break;
      active = text(node).startsWith(`${number}. `);
    }
    if (active) nodes.push(node);
  }
  return nodes.map(text).join(' ');
}

test('published and minified policy keeps the quota erasure exception consistent', async () => {
  for (const html of [policy, await minifyAsset('privacy.html', policy)]) {
    const document = parse(html);
    const collection = section(document, 2);
    const retention = section(document, 11);
    const rights = section(document, 12);
    assert.match(collection, /pseudonymous, not anonymous/);
    assert.match(collection, /HMAC/);
    for (const copy of [retention, rights]) {
      assert.match(copy, /current UTC (?:calendar )?month/);
      assert.match(copy, /first daily cleanup after (?:that month ends|month end)/);
      assert.match(copy, /raw-ID user\/pass/);
      assert.match(copy, /deleted/);
    }
    assert.match(retention, /not message text or audio/);
    assert.match(retention, /Server and service pools.*approximately three-month/);
    assert.match(rights, /pseudonymous vote-limit entry.*at most 30 days/);
    assert.match(collection, /24 hours of Plus.*four grants in a rolling 30-day/);
    assert.ok(find(document, (node) => attr(node, 'id') === 'google-hd-quota-retention'));
  }
});

test('privacy policy and auth copy avoid obsolete blanket claims', () => {
  const document = parse(policy);
  const copy = text(find(document, (node) => node.tagName === 'main'));
  assert.match(copy, /24 December 2026/);
  assert.doesNotMatch(copy, /sets no cookies|no consent banner is required|GitHub Pages|token lives only in your browser session/);
  assert.match(section(document, 6), /^6\. Voice transcription \(Plus or Premium, consent-first\)/);
  assert.match(section(document, 7), /browser-held OAuth credentials/);
  assert.match(section(document, 7), /server-side OAuth authorization-code flow/);
  assert.match(section(document, 8), /Secure and HttpOnly/);
  assert.match(section(document, 8), /Closing a tab alone may therefore leave a remembered login/);
  assert.match(section(document, 8), /language of the current visit is kept in sessionStorage ?, and a language you choose is also saved in localStorage/);

});

test('promises that Helper does not keep name the bots they apply to', () => {
  const document = parse(policy);
  assert.match(section(document, 2), /Vozen TTS never stores your real name/);
  assert.doesNotMatch(section(document, 2), /We never store your real name/);
  // Streak cards and games show the username, and nothing is spoken there.
  assert.match(section(document, 2), /server nickname, display name or username/);
  assert.doesNotMatch(section(document, 2), /only at the moment it is spoken/);
  assert.match(section(document, 11), /Server data — for Vozen TTS, Vozen Helper and Vozen Music, automatically deleted 30 days/);
  assert.doesNotMatch(section(document, 11), /after Vozen is removed from a server/);
});

test('the policy says what Vozen Helper and Vozen Music store and for how long', () => {
  const document = parse(policy);
  const [collection, bases, sharing, retention, rights] = [2, 3, 9, 11, 12].map((number) => section(document, number));
  for (const record of [
    /Levels and achievements — your XP/, /Moderation records — /, /Tickets — who opened a ticket/, /What you add — suggestions, tags/,
    /refuse private welcome messages, Helper keeps that choice for every server/, /Server economy — /, /Activity log — .*It never holds the text of a message/, /TikTok account/, /Your ratings — /,
    /Your listening time — off unless the server allows it and you turn it on/, /saved in the database/,
    /OpenAI receives only that instruction and the language of the reply, not the text of your ticket/,
  ]) assert.match(collection, record);
  // Both leaderboards list only the members who chose to appear.
  assert.match(collection, /leaderboards and rank cards only if you choose to with \/leaderboard-privacy/);
  assert.match(bases, /consent .*appearing on the leaderboards of Vozen Helper and Vozen Music/);
  assert.match(sharing, /OpenAI — /);
  assert.match(sharing, /Blockchain data provider — .*without your Discord ID/);
  assert.match(collection, /Reports to us — if you use Report to Vozen on a message, Helper sends/);
  // The periods of prune_retention in the Helper store.
  for (const period of [
    /who changed what in the panel: 30 days/, /activity log: 90 days/, /Giveaways and polls: 90 days after they end/,
    /history of how you earned XP: 1 year/, /Tickets: 1 year after they close/, /Moderation cases: 2 years/,
  ]) assert.match(retention, period);
  assert.match(retention, /your economy data 30 days later/);
  assert.match(retention, /\/privacy erase only works inside the server, so use it before you leave/);
  // Three commands share one name and do different things.
  assert.match(rights, /Erasure in Vozen TTS — \/privacy erase deletes .* across all servers/);
  assert.match(rights, /Erasure in Vozen Helper — \/privacy erase works on one server at a time/);
  assert.match(rights, /choice about private welcome messages and the list of messages you took off a starboard also stay/);
  assert.match(rights, /Erasure in Vozen Music — in one server, \/privacy erase:true .*Delete my data in every server/);
  for (let number = 1; number <= 15; number += 1) assert.ok(section(document, number), `section ${number}`);
  assert.doesNotMatch(policy, /Discord TTS bot|365 days/);
});

test('only Vozen TTS is called open source', () => {
  const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  for (const file of ['site/privacy.html', 'site/tts/index.html', 'site/tts.html']) {
    assert.doesNotMatch(read(file), /full code is public|All of Vozen's code/, file);
  }
  assert.match(section(parse(policy), 1), /Vozen TTS is open source/);
  assert.match(read('site/terms.html').replace(/\s+/g, ' '), /The source code of Vozen TTS is released under the <a [^>]+>GNU AGPL-3\.0 License/);
  for (const locale of ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    const { messages } = JSON.parse(read(`tools/i18n-marketing-src/${locale}.json`));
    assert.match(messages['feat.9.d'], /Vozen TTS/, locale);
    assert.ok(messages['ecosystem.githubAria'], locale);
  }

  const nav = read('site/js/global-nav-v1.js');
  const start = nav.indexOf('    const githubLabel = ');
  const label = (current) => vm.runInNewContext(`${nav.slice(start, nav.indexOf('host.outerHTML', start))}githubLabel;`, { current });
  assert.doesNotMatch(label('helper'), /open source|common\.github/i);
  assert.match(label('tts'), /open source/i);
  assert.ok(read('site/helper/index.html').includes(`<a class="nav__gh" href="https://github.com/Rexy40407/vozen" target="_blank" rel="noopener" ${label('helper')}>`));
});

test('the policy names only commands that exist', () => {
  const catalogue = readFileSync(new URL('../../site/js/commands-v1.js', import.meta.url), 'utf8');
  const commands = [...policy.matchAll(/<code>(\/[a-z-]+)/g)].map((match) => match[1]);
  assert.ok(commands.includes('/top-speakers'));
  for (const command of commands) assert.match(catalogue, new RegExp(`\\["${command}[ "]`), command);
});
