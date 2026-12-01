import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The site runs without a browser analytics beacon: under the ePrivacy rules
// (EDPB Guidelines 2/2023) a script that makes the visitor's browser send data
// needs consent. Traffic numbers come from Cloudflare's server-side analytics.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'site');

const banned = [
  ['the Cloudflare beacon host', /cloudflareinsights\.com/],
  ['the analytics opt-in marker', /data-vozen-public-analytics/],
  ['the analytics config script', /analytics-config\.js/],
  ['the analytics loader script', /web-analytics-v1\.js/],
  ['a Cloudflare beacon attribute', /data-cf-beacon/],
];

const offenders = [];
const walk = dir => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(html|js)$/.test(entry.name)) {
      const text = readFileSync(full, 'utf8');
      for (const [label, pattern] of banned) {
        if (pattern.test(text)) offenders.push(`${path.relative(root, full)}: ${label}`);
      }
    }
  }
};
walk(site);

assert.deepEqual(offenders, [], `browser analytics must stay off the site:\n${offenders.join('\n')}`);
assert.equal(existsSync(path.join(site, 'js', 'analytics-config.js')), false);
assert.equal(existsSync(path.join(site, 'js', 'web-analytics-v1.js')), false);
for (const [relative, label] of [
  ['tools/serve-site.mjs', 'the local preview CSP'],
  ['deploy/cloudflare/_headers', 'the production CSP'],
]) {
  assert.equal(
    /cloudflareinsights\.com/.test(readFileSync(path.join(root, relative), 'utf8')),
    false,
    `${label} must not allow the beacon host`,
  );
}

console.log('No browser analytics beacon on the public site.');
