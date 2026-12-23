import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

test('music install links request the permissions the player needs', () => {
  const html = readFileSync('site/music/index.html','utf8');
  const invites = [...html.matchAll(/href="(https:\/\/discord\.com\/oauth2\/authorize[^"]*)"/g)]
    .map(([,href]) => new URL(href.replaceAll('&amp;','&')).searchParams);
  assert.equal(invites.length, 3);
  const needed = {
    'View Channel': 1n << 10n, 'Send Messages': 1n << 11n, 'Embed Links': 1n << 14n,
    'Attach Files': 1n << 15n, 'Connect': 1n << 20n, 'Speak': 1n << 21n,
  };
  for (const invite of invites) {
    assert.equal(invite.get('client_id'), '1564573935234973817');
    assert.equal(invite.get('permissions'), '3197952');
    for (const [name, bit] of Object.entries(needed)) assert.ok(BigInt(invite.get('permissions')) & bit, name);
  }
});
