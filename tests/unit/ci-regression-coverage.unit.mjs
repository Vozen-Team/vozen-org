import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

const notInCi = new Map([
  ['helper-feature-layouts-regression.mjs', 'needs its own preview server; feature-layouts.test.ts covers the layout files'],
]);

test('every Helper browser regression runs in CI or says why it does not', async () => {
  const workflow = await readFile('.github/workflows/pages.yml', 'utf8');
  const sessionCheck = await readFile('tools/auth-session-check.mjs', 'utf8');
  const scripts = (await readdir('tools')).filter((name) => /^helper-.*-regression\.mjs$/.test(name));
  const runsInCi = (name) => new RegExp(`^\\s+node tools/${name}\\s*$`, 'm').test(workflow)
    || sessionCheck.includes(`await import('./${name}')`);
  assert.deepEqual(scripts.filter((name) => !runsInCi(name) && !notInCi.has(name)), []);
  assert.deepEqual([...notInCi.keys()].filter((name) => !scripts.includes(name) || runsInCi(name)), [], 'the exceptions are still needed');
});

test('Helper browser regressions use the port that CI serves', async () => {
  const workflow = await readFile('.github/workflows/pages.yml', 'utf8');
  const port = workflow.match(/node tools\/serve-site\.mjs (\d+) &/)?.[1];
  const scripts = [...workflow.matchAll(/^\s+node (tools\/helper-\S+-regression\.mjs)\s*$/gm)].map((match) => match[1]);
  assert.ok(port && scripts.length);
  for (const script of scripts) {
    const ports = [...(await readFile(script, 'utf8')).matchAll(/127\.0\.0\.1:(\d+)/g)].map((match) => match[1]);
    assert.deepEqual(ports.filter((value) => value !== port), [], `${script} opens a port that CI does not serve`);
  }
});
