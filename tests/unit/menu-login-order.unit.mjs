import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

// The scripts of a page in the order they run; an async script has no place in that order.
function runOrder(html) {
  const scripts = [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map(([tag, src]) => ({
    name: src.replace(/\?.*$/, '').split('/').pop(),
    deferred: /\sdefer[\s=>]/.test(tag),
    unordered: /\sasync[\s=>]/.test(tag),
  })).filter(script => !script.unordered);
  return [...scripts.filter(script => !script.deferred), ...scripts.filter(script => script.deferred)].map(script => script.name);
}

test('the order of scripts follows defer and leaves async out', () => {
  assert.deepEqual(runOrder('<script defer src="a.js"></script><script src="/js/b.js?v=1"></script><script defer="" src="c.js"></script><script async src="d.js"></script>'), ['b.js', 'a.js', 'c.js']);
});

test('every page with the menu knows the client id before the menu reads the saved login', () => {
  const pages = readdirSync('site', { recursive: true }).filter(file => file.endsWith('.html'))
    .map(file => [file.replaceAll(path.sep, '/'), readFileSync(path.join('site', file), 'utf8')])
    .filter(([, html]) => html.includes('/global-nav-v1.js'));
  for (const file of ['premium.html', 'commands/index.html', 'helper/index.html', 'ko/helper/index.html', 'music/index.html']) {
    assert.ok(pages.some(([name]) => name === file), file);
  }
  const wrong = pages.filter(([, html]) => {
    const order = runOrder(html);
    const config = order.indexOf('oauth-config.js');
    const menu = order.indexOf('global-nav-v1.js');
    return config < 0 || menu < 0 || config > menu;
  });
  assert.deepEqual(wrong.map(([name]) => name), []);
});
