import { afterEach, describe, expect, it, vi } from 'vitest';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function loadPanel(exchange: () => Response) {
  const token = 'a'.repeat(40);
  const values = new Map<string, string>([
    ['vozen.ecosystem.dtoken', token],
    ['vozen.ecosystem.auth.v2', JSON.stringify({ version: 2, token, expiresAt: Date.now() + 60_000 })],
  ]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  const location = { pathname: '/panel/overview/', search: '', hash: '', hostname: 'vozen.org', href: 'https://vozen.org/panel/overview/' };
  vi.stubGlobal('sessionStorage', storage);
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('location', location);
  vi.stubGlobal('window', {
    location, localStorage: storage, history: { replaceState: vi.fn() },
    addEventListener: vi.fn(), dispatchEvent: vi.fn(), setTimeout, clearTimeout,
  });
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url.replace(/^.*\/api\//, '/api/'));
    return url.endsWith('/api/session/vozen') ? exchange() : json(401, { code: 'unauthorized' });
  });
  vi.resetModules();
  return { api: await import('./api'), requests };
}

afterEach(() => vi.unstubAllGlobals());

describe('account without Helper servers', () => {
  it('is told apart from an account that has to sign in', async () => {
    const { api, requests } = await loadPanel(() => json(403, { code: 'guild_not_managed', message: 'guild_not_managed' }));
    await expect(api.api.meOrBootstrap()).rejects.toBeInstanceOf(api.NoHelperServersError);
    expect(requests).toEqual(['/api/me', '/api/session/vozen']);
  });

  it.each([
    ['an expired account session', () => json(401, { code: 'unauthorized' })],
    ['a Discord outage', () => new Response('<html>', { status: 502 })],
  ])('keeps the sign-in path for %s', async (_name, exchange) => {
    const { api } = await loadPanel(exchange);
    await expect(api.api.meOrBootstrap()).rejects.toMatchObject({ name: 'ApiError', status: 401 });
  });

  it('shows Add a server when the account has no Helper servers', async () => {
    await loadPanel(() => json(403, {}));
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { ServerPicker } = await import('./App');
    const html = renderToStaticMarkup(<ServerPicker guilds={[]} onSelect={() => {}} />);
    expect(html).toContain('Helper is not in any server you manage yet');
    expect(html).toContain('href="https://api.vozen.org/rust/api/install/start">Add a server</a>');
  });
});
