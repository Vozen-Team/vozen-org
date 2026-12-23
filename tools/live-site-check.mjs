import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const pages = ['/', '/tts/', '/premium', '/account/', '/panel/'];

export async function readRelease(artifact = '.pages-artifact') {
  const headers = await readFile('deploy/cloudflare/_headers', 'utf8');
  const csp = headers.match(/^\s+Content-Security-Policy: (.+)$/m)?.[1].trim();
  const home = await readFile(resolve(artifact, 'index.html'), 'utf8');
  const scripts = [...home.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js\?(?:[^"]*&(?:amp;)?)?v=[0-9a-f]{12})"/g)].map((match) => match[1]);
  if (!csp || !scripts.length) throw new Error('the published release has no CSP or no versioned home script');
  return { csp, scripts };
}

// Strict-Transport-Security is not compared: the Cloudflare zone replaces it.
async function pageProblem(origin, page, { csp, scripts }) {
  try {
    const response = await fetch(new URL(page, origin), { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    const html = await response.text();
    if (response.status !== 200) return `${page} answered ${response.status}`;
    if (response.headers.get('content-security-policy') !== csp) return `${page} does not send the CSP from deploy/cloudflare/_headers`;
    const missing = page === '/' ? scripts.filter((script) => !html.includes(script)) : [];
    return missing.length ? `${page} does not load ${missing.join(', ')}` : null;
  } catch (error) {
    return `${page} did not answer (${error.cause?.code ?? error.message})`;
  }
}

// A new version takes a moment to reach every Cloudflare location.
export async function checkLiveSite(origin, release, { attempts = 12, wait = 10_000 } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    const problems = (await Promise.all(pages.map((page) => pageProblem(origin, page, release)))).filter(Boolean);
    if (!problems.length || attempt >= attempts) return problems;
    await delay(wait);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const origin = process.env.LIVE_ORIGIN || 'https://vozen.org';
  const problems = await checkLiveSite(origin, await readRelease());
  if (problems.length) {
    console.error(`This release is already live on ${origin}, but it failed the check:
${problems.map((problem) => `- ${problem}`).join('\n')}

Way back (details in deploy/cloudflare/README.md, "If a release breaks the site"):
  wrangler deployments list --name vozen-site
  wrangler rollback <version-id> --name vozen-site
Then revert the change on main, or the next publish brings it back.`);
    process.exitCode = 1;
  } else console.log(`[live-site-check] ${pages.length} pages of ${origin} serve this release`);
}
