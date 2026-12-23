import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const main = await readFile(new URL('../../site/js/main-v51.js', import.meta.url), 'utf8');
const source = main.slice(main.indexOf('function resetStaleOAuthSession()'), main.indexOf('let panelState ='));

function open(stored) {
  const values = new Map(Object.entries(stored));
  vm.runInNewContext(source, {
    ECOSYSTEM_CLIENT_ID: 'current', OAUTH_CLIENT_KEY: 'vozen.oauth.client', LEGACY_TOK_KEY: 'legacy', TOK_KEY: 'token',
    NAV_USER_KEY: 'nav', STATE_KEY: 'state', AUTH_REV_KEY: 'rev', AUTH_EXP_KEY: 'exp',
    sessionStorage: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: key => values.delete(key),
    },
  });
  return values;
}

test('the first visit of a tab keeps the page that asked for the sign-in', () => {
  const values = open({ 'vozen.returnTo': '/panel/welcome/', token: 'unknown origin' });
  assert.equal(values.get('vozen.returnTo'), '/panel/welcome/');
  assert.equal(values.get('vozen.oauth.client'), 'current');
  assert.equal(values.has('token'), false);
});

test('a sign-in of another OAuth client is discarded with its return address', () => {
  const values = open({ 'vozen.oauth.client': 'previous', 'vozen.returnTo': '/dashboard', token: 'old' });
  assert.equal(values.has('vozen.returnTo'), false);
  assert.equal(values.has('token'), false);
});

test('later visits change nothing', () => {
  const values = open({ 'vozen.oauth.client': 'current', 'vozen.returnTo': '/panel/', token: 'kept' });
  assert.equal(values.get('vozen.returnTo'), '/panel/');
  assert.equal(values.get('token'), 'kept');
});
