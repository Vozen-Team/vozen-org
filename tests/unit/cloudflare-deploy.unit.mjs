import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkLiveSite, readRelease } from '../../tools/live-site-check.mjs';

test('Cloudflare preview is isolated and production only routes the public site', async () => {
  const config = JSON.parse(await readFile('deploy/cloudflare/wrangler.jsonc', 'utf8'));
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.deepEqual(config.routes, ['vozen.org/*', 'www.vozen.org/*'].map(pattern => ({ pattern, zone_name: 'vozen.org' })));
  assert.equal(config.main, undefined);
  assert.deepEqual(config.env.preview.routes, []);
  assert.equal(config.env.preview.workers_dev, true);
  assert.notEqual(config.env.preview.name, config.name);
  assert.deepEqual(config.env.preview.assets, config.assets);
  assert.equal(config.assets.not_found_handling, '404-page');
});

test('publication requires validation and explicitly enabled protected main deployment', async () => {
  const workflow = await readFile('.github/workflows/pages.yml', 'utf8');
  const job = workflow.slice(workflow.indexOf('  deploy-cloudflare:'));
  assert.match(job, /needs: validate/);
  assert.match(job, /github\.event_name != 'pull_request'/);
  assert.match(job, /github\.ref == 'refs\/heads\/main'/);
  assert.match(job, /vars\.CLOUDFLARE_SITE_PUBLISH == 'true'/);
  assert.match(job, /name: vozen-static-\$\{\{ github\.sha \}\}/);
  assert.ok(job.indexOf('npm ci --prefix deploy/cloudflare --ignore-scripts') < job.indexOf('CLOUDFLARE_API_TOKEN:'));
  assert.equal((await readFile('deploy/cloudflare/package-lock.json', 'utf8')).includes('"wrangler": "4.153.0"'), true);
  const headers = await readFile('deploy/cloudflare/_headers', 'utf8');
  assert.match(headers, /https:\/\/:worker\.:account\.workers\.dev\/\*\s+X-Robots-Tag: noindex/);
});

test('links to the removed documentation lead to the public commands page', async () => {
  const redirects = (await readFile('deploy/cloudflare/_redirects', 'utf8')).split(/\r?\n/).filter(Boolean);
  // Discord messages already posted keep these addresses, and exact rules go before wildcards.
  assert.deepEqual(redirects, ['/docs /commands/ 301', '/docs/* /commands/ 301']);
  await access('site/commands/index.html');
  const workflow = await readFile('.github/workflows/pages.yml', 'utf8');
  const copy = workflow.indexOf('cp deploy/cloudflare/_redirects .pages-artifact/_redirects');
  assert.ok(copy > 0 && copy < workflow.indexOf('wrangler deploy --config'));
});

test('origin headers carry the production CSP served by the local preview server', async () => {
  const headers = await readFile('deploy/cloudflare/_headers', 'utf8');
  const server = await readFile('tools/serve-site.mjs', 'utf8');
  const expected = server.match(/const productionCsp = "([^"]+)";/)?.[1];
  assert.ok(expected, 'tools/serve-site.mjs defines productionCsp');
  const block = headers.split(/\r?\n\r?\n/).find((section) => section.startsWith('/*'));
  const csp = block?.match(/^\s+Content-Security-Policy: (.+)$/m)?.[1].trim();
  assert.equal(csp, expected);
  assert.match(csp, /(?:^|; )frame-ancestors 'none'(?:;|$)/);
  assert.match(csp, /(?:^|; )object-src 'none'(?:;|$)/);
});

test('publication ends with a live check that keeps the way back within reach', async () => {
  const workflow = await readFile('.github/workflows/pages.yml', 'utf8');
  const job = workflow.slice(workflow.indexOf('  deploy-cloudflare:'));
  const check = job.indexOf('run: node tools/live-site-check.mjs');
  assert.ok(check > job.indexOf('wrangler deploy --config'), 'the live check runs after wrangler deploy');
  assert.match(workflow, /name: vozen-static-\$\{\{ github\.sha \}\}[^-]+path: \.\/\.pages-artifact\s+include-hidden-files: true\s+retention-days: 30\s/);
});

test('live check compares every versioned home script, wherever its version is in the address', async () => {
  const scripts = ['js/home.js?v=0123456789ab', 'js/main.js?oauth=x&amp;auth-tabs=1&amp;v=ba9876543210'];
  const artifact = await mkdtemp(join(tmpdir(), 'vozen-release-'));
  try {
    await writeFile(join(artifact, 'index.html'), scripts.map(script => `<script src="${script}" defer></script>`).join(''));
    assert.deepEqual((await readRelease(artifact)).scripts, scripts);
  } finally {
    await rm(artifact, { recursive: true, force: true });
  }
  const home = await readFile('site/index.html', 'utf8');
  assert.equal((await readRelease('site')).scripts.length, home.match(/<script\b[^>]*\bsrc="[^"]*\bv=[0-9a-f]{12}/g).length);
});

test('live check accepts the published release and names what differs', async () => {
  const release = { csp: "default-src 'self'", scripts: ['js/home.js?v=0123456789ab'] };
  const good = { status: 200, csp: release.csp, body: `<script src="${release.scripts[0]}"></script>` };
  let answers = {};
  let homeReads = 0;
  const server = createServer((request, response) => {
    if (request.url === '/') homeReads += 1;
    const answer = { ...good, ...answers[request.url] };
    if (answer.freshAfter >= homeReads) answer.body = 'previous release';
    response.writeHead(answer.status, { 'Content-Security-Policy': answer.csp, Location: '/' }).end(answer.body);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.deepEqual(await checkLiveSite(origin, release, { attempts: 1 }), []);
    answers = { '/': { body: 'previous release' }, '/premium': { status: 301 }, '/panel/': { csp: "default-src *" } };
    assert.deepEqual(await checkLiveSite(origin, release, { attempts: 2, wait: 1 }), [
      '/ does not load js/home.js?v=0123456789ab',
      '/premium answered 301',
      '/panel/ does not send the CSP from deploy/cloudflare/_headers',
    ]);
    homeReads = 0;
    answers = { '/': { freshAfter: 2 } };
    assert.deepEqual(await checkLiveSite(origin, release, { attempts: 5, wait: 1 }), []);
    assert.equal(homeReads, 3, 'an old copy at the edge is read again until the new one arrives');
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
});
