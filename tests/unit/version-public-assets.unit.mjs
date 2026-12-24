import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const tool = resolve('tools/version-public-assets.mjs');
const script = "const greeting = 'Ol\u00e1';\nconsole.log(greeting);\n";

async function versionedPage(root, source) {
  await mkdir(join(root, 'site', 'js'), { recursive: true });
  await writeFile(join(root, 'site', 'js', 'app.js'), source);
  await writeFile(join(root, 'site', 'index.html'), '<script defer src="js/app.js"></script>\n');
  await run(process.execPath, [tool], { cwd: root });
  return readFile(join(root, 'site', 'index.html'), 'utf8');
}

test('an asset has the version of its published LF file in Windows and Linux checkouts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vozen-asset-version-'));
  try {
    const published = createHash('sha256').update(script).digest('hex').slice(0, 12);
    const expected = `<script defer src="js/app.js?v=${published}"></script>\n`;
    assert.equal(await versionedPage(root, script), expected);
    assert.equal(await versionedPage(root, script.replaceAll('\n', '\r\n')), expected);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('every checkout keeps the line endings that git stores', async () => {
  assert.match(await readFile('.gitattributes', 'utf8'), /^\* text=auto eol=lf$/m);
});
