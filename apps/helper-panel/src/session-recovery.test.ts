import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Api = typeof import('./api');

const accountToken = 'account-token-'.padEnd(40, 'a');
const authStoreKey = 'vozen.ecosystem.auth.v2';
const profile = (username: string) => JSON.stringify({ user: { id: '1', username } });
const signedIn = (nav: string | null = profile('current')) => JSON.stringify({ version: 2, token: accountToken, revision: 1, expiresAt: Date.now() + 3_600_000, nav });
const copyInThisTab = (token: string, username: string) => new Map([
  ['vozen.ecosystem.dtoken', token],
  ['vozen.ecosystem.authexp', String(Date.now() + 60_000)],
  ['vozen.navuser', profile(username)],
]);
const redraws = () => vi.mocked(window.dispatchEvent).mock.calls.filter(([event]) => event.type === 'vozen:authsync').length;

let mod: Api;
let saveFailureKind: typeof import('./api-errors').saveFailureKind;
let account: Map<string, string>;
let tab: Map<string, string>;
let calls: string[];
/** Account tokens that the panel sent to open a session. */
let exchanged: string[];
/** Server that the shared session points at, or null once it expired. */
let session: string | null;
let answer: (call: string) => Response | Promise<Response> | undefined;
let saved: Array<{ guild: string | null; expected: string | undefined }>;

const storage = (values: Map<string, string>) => ({
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
  removeItem: (key: string) => void values.delete(key),
});
const refuse = (status: number, code: string) => Response.json({ code, message: code }, { status });
const count = (call: string) => calls.filter(item => item === call).length;
const save = () => mod.api.saveFeature('community.levels', true, { xpMin: 15 }, 1);

beforeEach(async () => {
  account = new Map([[authStoreKey, signedIn()]]);
  tab = new Map();
  calls = [];
  exchanged = [];
  saved = [];
  session = null;
  answer = () => undefined;
  vi.stubGlobal('localStorage', storage(account));
  vi.stubGlobal('sessionStorage', storage(tab));
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('window', { location: { hash: '' }, setTimeout, clearTimeout, dispatchEvent: vi.fn(), addEventListener: vi.fn() });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const call = `${init.method ?? 'GET'} ${new URL(url).pathname.replace(/^.*?(?=\/api\/)/, '')}`;
    calls.push(call);
    if (call === 'POST /api/session/vozen') exchanged.push(JSON.parse(String(init.body)).token as string);
    const custom = await answer(call);
    if (custom) return custom;
    if (call === 'POST /api/session/vozen') {
      // A new session always starts on the first server the account manages.
      session = '10';
      return Response.json({ ok: true });
    }
    if (!session) return refuse(401, 'unauthenticated');
    if (call === 'GET /api/me') return Response.json({ id: 'user', guildId: session, expiresAt: '2099-01-01T00:00:00Z' });
    if (call === 'POST /api/session/switch') {
      session = JSON.parse(String(init.body)).guild_id as string;
      return Response.json({ ok: true, guildId: session });
    }
    if (call.startsWith('PUT ')) saved.push({ guild: session, expected: (init.headers as Record<string, string>)['X-Vozen-Guild'] });
    return Response.json({ guildId: session, revision: 2, config: {}, enabled: true });
  }));
  vi.resetModules();
  mod = await import('./api');
  // Loaded again with the API module, so both know the same ApiError.
  ({ saveFailureKind } = await import('./api-errors'));
  mod.setExpectedGuild('20');
});
afterEach(() => vi.unstubAllGlobals());

describe('expired session in an open panel', () => {
  it('renews it, returns to the displayed server and only then sends the change again', async () => {
    const result = await save();
    expect(result.guildId).toBe('20');
    expect(calls).toEqual([
      'PUT /api/config/features/community.levels',
      'POST /api/session/vozen',
      'GET /api/me',
      'POST /api/session/switch',
      'PUT /api/config/features/community.levels',
    ]);
    expect(saved).toEqual([{ guild: '20', expected: '20' }]);
  });

  it('does not change server when the new session is already on the displayed one', async () => {
    mod.setExpectedGuild('10');
    await save();
    expect(count('POST /api/session/switch')).toBe(0);
    expect(saved).toEqual([{ guild: '10', expected: '10' }]);
  });

  it('reports the expired session once when it cannot be renewed', async () => {
    answer = call => (call === 'POST /api/session/vozen' ? refuse(401, 'invalid_token') : undefined);
    const error = await save().catch((cause: unknown) => cause);
    expect(saveFailureKind(error)).toBe('auth');
    expect(calls).toEqual(['PUT /api/config/features/community.levels', 'POST /api/session/vozen']);
  });

  it('never sends the change to another server', async () => {
    answer = call => (call === 'POST /api/session/switch' ? refuse(403, 'guild_not_managed') : undefined);
    const error = await save().catch((cause: unknown) => cause);
    expect(saveFailureKind(error)).toBe('auth');
    expect(saved).toEqual([]);
  });

  it('brings the session back before the next request when that failed once', async () => {
    let refusals = 1;
    answer = call => (call === 'POST /api/session/switch' && refusals-- > 0 ? refuse(503, 'temporary_failure') : undefined);
    expect(saveFailureKind(await mod.api.stats().catch((cause: unknown) => cause))).toBe('auth');
    expect(session).toBe('10');
    const answers = await Promise.all([mod.api.stats(), mod.api.features()]);
    expect(answers.map(item => item.guildId)).toEqual(['20', '20']);
    await save();
    expect(saved).toEqual([{ guild: '20', expected: '20' }]);
    expect(count('POST /api/session/switch')).toBe(2);
    expect(count('POST /api/session/vozen')).toBe(1);
  });

  it('asks nothing of another server while the session cannot come back, and still lets the person choose one', async () => {
    let refused = true;
    answer = call => (call === 'POST /api/session/switch' && refused ? refuse(403, 'guild_not_managed') : undefined);
    for (const read of [mod.api.stats, mod.api.stats, mod.api.features, save]) {
      expect(saveFailureKind(await read().catch((cause: unknown) => cause))).toBe('auth');
    }
    expect([count('GET /api/stats'), count('GET /api/config/features'), saved.length]).toEqual([1, 0, 0]);
    expect(count('POST /api/session/vozen')).toBe(1);
    refused = false;
    const before = calls.length;
    await mod.api.switchGuild('30');
    expect(calls.slice(before)).toEqual(['POST /api/session/switch']);
    mod.setExpectedGuild('30');
    expect((await mod.api.stats()).guildId).toBe('30');
  });

  it('takes a session that another tab started to the displayed server', async () => {
    answer = call => (call === 'POST /api/session/vozen' ? refuse(401, 'invalid_token') : undefined);
    expect(saveFailureKind(await save().catch((cause: unknown) => cause))).toBe('auth');
    session = '10';
    await save();
    expect(saved).toEqual([{ guild: '20', expected: '20' }]);
    expect(count('POST /api/session/vozen')).toBe(1);
  });

  it('gives up after sending the change again once', async () => {
    answer = call => (call.startsWith('PUT ') ? refuse(401, 'unauthenticated') : undefined);
    const error = await save().catch((cause: unknown) => cause);
    expect(saveFailureKind(error)).toBe('auth');
    expect(count('PUT /api/config/features/community.levels')).toBe(2);
    expect(count('POST /api/session/vozen')).toBe(1);
  });

  it('renews once for requests that expired together, even when one answer is late', async () => {
    let late: (response: Response) => void = () => {};
    let held = false;
    answer = call => {
      if (call !== 'GET /api/stats' || held) return undefined;
      held = true;
      return new Promise<Response>(resolve => { late = resolve; });
    };
    const slow = mod.api.stats();
    const [quotas, features] = await Promise.all([mod.api.quotas(), mod.api.features()]);
    late(refuse(401, 'unauthenticated'));
    expect((await slow).guildId).toBe('20');
    expect(quotas).toMatchObject({ guildId: '20' });
    expect(features).toMatchObject({ guildId: '20' });
    expect(count('POST /api/session/vozen')).toBe(1);
    expect(count('POST /api/session/switch')).toBe(1);
  });

  it('asks for the account once when requests that expired together cannot be renewed', async () => {
    answer = call => (call === 'POST /api/session/vozen' ? refuse(503, 'temporary_failure') : undefined);
    const results = await Promise.allSettled([mod.api.quotas(), mod.api.features(), mod.api.stats()]);
    expect(results.map(result => result.status)).toEqual(['rejected', 'rejected', 'rejected']);
    expect(count('POST /api/session/vozen')).toBe(1);
  });

  it('holds new requests until the session is back on the displayed server', async () => {
    let finish: () => void = () => {};
    answer = call => (call === 'POST /api/session/switch' ? new Promise(resolve => { finish = () => resolve(undefined as never); }) : undefined);
    const first = mod.api.stats();
    await vi.waitFor(() => expect(count('POST /api/session/switch')).toBe(1));
    const second = save();
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(saved).toEqual([]);
    finish();
    await Promise.all([first, second]);
    expect(saved).toEqual([{ guild: '20', expected: '20' }]);
  });

  it('renews again when the session expires a second time', async () => {
    await save();
    session = null;
    await save();
    expect(count('POST /api/session/vozen')).toBe(2);
    expect(saved).toEqual([{ guild: '20', expected: '20' }, { guild: '20', expected: '20' }]);
  });

  it('does not sign in again after the account was signed out in another tab', async () => {
    tab.set('vozen.ecosystem.dtoken', accountToken);
    account.delete(authStoreKey);
    const error = await save().catch((cause: unknown) => cause);
    expect(saveFailureKind(error)).toBe('auth');
    expect(count('POST /api/session/vozen')).toBe(0);
  });

  it('uses the account of the latest sign-in instead of an old copy in this tab', async () => {
    tab.set('vozen.ecosystem.dtoken', 'old-token-'.padEnd(40, 'b'));
    await save();
    expect(exchanged).toEqual([accountToken]);
  });

  it('chooses another server after the session expired', async () => {
    await mod.api.switchGuild('30');
    expect(session).toBe('30');
    expect(count('POST /api/session/vozen')).toBe(1);
  });

  it('chooses another server only after a renewal in progress', async () => {
    let finish: () => void = () => {};
    answer = call => (call === 'POST /api/session/vozen' ? new Promise(resolve => { finish = () => resolve(undefined as never); }) : undefined);
    const reading = mod.api.stats();
    await vi.waitFor(() => expect(count('POST /api/session/vozen')).toBe(1));
    const choosing = mod.api.switchGuild('30');
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(count('POST /api/session/switch')).toBe(0);
    finish();
    await Promise.all([reading, choosing]);
    expect(session).toBe('30');
  });

  it('does not repeat a request that was cancelled meanwhile', async () => {
    const controller = new AbortController();
    answer = call => { if (call === 'POST /api/session/vozen') controller.abort(); return undefined; };
    const error = await mod.api.stats({ signal: controller.signal }).catch((cause: unknown) => cause);
    expect(error).toMatchObject({ name: 'AbortError' });
    expect(count('GET /api/stats')).toBe(1);
  });

  it('leaves other refusals alone', async () => {
    session = '20';
    answer = call => (call.startsWith('PUT ') ? refuse(401, 'tiktok_reconnect_required') : undefined);
    const error = await save().catch((cause: unknown) => cause);
    expect(saveFailureKind(error)).toBe('other');
    expect(calls).toEqual(['PUT /api/config/features/community.levels']);
  });
});

describe('opening the panel without a session', () => {
  it('exchanges the account of this tab once and keeps the server of the new session', async () => {
    mod.setExpectedGuild(null);
    const copy = copyInThisTab(accountToken, 'this tab');
    copy.forEach((value, key) => tab.set(key, value));
    expect((await mod.api.meOrBootstrap()).guildId).toBe('10');
    expect(calls).toEqual(['GET /api/me', 'POST /api/session/vozen', 'GET /api/me']);
    expect(tab).toEqual(copy);
    expect(redraws()).toBe(0);
  });

  it('does not sign in again after the account was signed out in another tab', async () => {
    mod.setExpectedGuild(null);
    tab.set('vozen.ecosystem.dtoken', accountToken);
    tab.set('vozen.ecosystem.authexp', String(Date.now() + 3_600_000));
    tab.set('vozen.navuser', '{"user":{"username":"sample"}}');
    account.delete(authStoreKey);
    const error = await mod.api.meOrBootstrap().catch((cause: unknown) => cause);
    expect(saveFailureKind(error)).toBe('auth');
    expect(calls).toEqual(['GET /api/me']);
    // The account page, where this tab goes next, would trust the same copy.
    expect([...tab.keys()]).toEqual([]);
  });

  it('opens the account of the latest sign-in instead of an old copy in this tab', async () => {
    mod.setExpectedGuild(null);
    copyInThisTab('old-token-'.padEnd(40, 'b'), 'old').forEach((value, key) => tab.set(key, value));
    expect((await mod.api.meOrBootstrap()).guildId).toBe('10');
    expect(exchanged).toEqual([accountToken]);
    // The account page signs in with a token kept here, so the old one goes away and only the name changes.
    expect([...tab]).toEqual([['vozen.navuser', profile('current')]]);
    expect(redraws()).toBe(1);
  });

  it('drops the old copy when the open session already belongs to the latest sign-in', async () => {
    session = '10';
    mod.setExpectedGuild(null);
    answer = call => (call === 'GET /api/me' ? Response.json({ id: '1', guildId: '10', expiresAt: '2099-01-01T00:00:00Z' }) : undefined);
    copyInThisTab('old-token-'.padEnd(40, 'b'), 'old').forEach((value, key) => tab.set(key, value));
    await mod.api.meOrBootstrap();
    expect(calls).toEqual(['GET /api/me']);
    expect([...tab]).toEqual([['vozen.navuser', profile('current')]]);
    expect(redraws()).toBe(1);
  });

  it.each([
    ['the latest sign-in has no profile yet', 'old-token-'.padEnd(40, 'b'), null, undefined],
    ['this tab only holds the old name', null, 'current', 'current'],
  ])('drops the name of another account when %s', async (_case, token, latest, shown) => {
    session = '10';
    mod.setExpectedGuild(null);
    answer = call => (call === 'GET /api/me' ? Response.json({ id: '2', guildId: '10', expiresAt: '2099-01-01T00:00:00Z' }) : undefined);
    const nav = (username: string) => JSON.stringify({ user: { id: '2', username } });
    account.set(authStoreKey, signedIn(latest && nav(latest)));
    if (token) copyInThisTab(token, 'old').forEach((value, key) => tab.set(key, value));
    else tab.set('vozen.navuser', profile('old'));
    await mod.api.meOrBootstrap();
    expect(tab.get('vozen.navuser')).toBe(shown && nav(shown));
    expect(tab.has('vozen.ecosystem.dtoken')).toBe(false);
  });

  it('drops its copy as soon as another tab signs out', () => {
    copyInThisTab(accountToken, 'this tab').forEach((value, key) => tab.set(key, value));
    account.delete(authStoreKey);
    const heard = vi.mocked(window.addEventListener).mock.calls.filter(([type]) => type === 'storage');
    for (const [, listener] of heard) (listener as (event: Partial<StorageEvent>) => void)({ key: authStoreKey, newValue: null });
    expect([...tab.keys()]).toEqual([]);
  });

  it('forgets why the session ended once it is back', async () => {
    tab.set('vozen.authReason', 'account.sessionExpired');
    mod.setExpectedGuild(null);
    await mod.api.meOrBootstrap();
    expect(tab.has('vozen.authReason')).toBe(false);
  });

  it('keeps the copy of this tab when the open session belongs to another account', async () => {
    session = '10';
    mod.setExpectedGuild(null);
    const copy = copyInThisTab('old-token-'.padEnd(40, 'b'), 'old');
    copy.forEach((value, key) => tab.set(key, value));
    await mod.api.meOrBootstrap();
    expect(tab).toEqual(copy);
    expect(redraws()).toBe(0);
  });

  it.each([
    ['says that a login past its date ran out', -1000, 'account.sessionExpired'],
    ['says nothing after a sign-out in another tab', 60_000, undefined],
  ])('%s when the saved copy is gone', async (_case, left, reason) => {
    mod.setExpectedGuild(null);
    copyInThisTab(accountToken, 'this tab').forEach((value, key) => tab.set(key, value));
    tab.set('vozen.ecosystem.authexp', String(Date.now() + left));
    account.delete(authStoreKey);
    await mod.api.meOrBootstrap().catch(() => undefined);
    expect(tab.get('vozen.authReason')).toBe(reason);
    expect(tab.has('vozen.ecosystem.dtoken')).toBe(false);
  });

  it('does not keep the old name when the latest sign-in has no profile yet', async () => {
    mod.setExpectedGuild(null);
    copyInThisTab('old-token-'.padEnd(40, 'b'), 'old').forEach((value, key) => tab.set(key, value));
    account.set(authStoreKey, signedIn(null));
    expect((await mod.api.meOrBootstrap()).guildId).toBe('10');
    expect([...tab.keys()]).toEqual([]);
    expect(redraws()).toBe(1);
  });

  it('uses the copy of this tab when the stored sign-in cannot be read', async () => {
    mod.setExpectedGuild(null);
    const copy = copyInThisTab(accountToken, 'this tab');
    copy.forEach((value, key) => tab.set(key, value));
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect((await mod.api.meOrBootstrap()).guildId).toBe('10');
    expect(exchanged).toEqual([accountToken]);
    expect(tab).toEqual(copy);
    expect(redraws()).toBe(0);
  });

  it.each([
    ['without other tabs to ask', undefined],
    ['when no other tab answers', class { addEventListener() {} postMessage() {} close() {} }],
    ['when other tabs cannot be asked', class { constructor() { throw new Error('blocked'); } }],
  ])('uses the sign-in stored by the account page %s', async (_case, channel) => {
    mod.setExpectedGuild(null);
    vi.stubGlobal('BroadcastChannel', channel);
    const stored = account.get(authStoreKey);
    expect((await mod.api.meOrBootstrap()).guildId).toBe('10');
    expect(count('POST /api/session/vozen')).toBe(1);
    expect(account.get(authStoreKey)).toBe(stored);
  });

  it.each([
    ['expired', JSON.stringify({ version: 2, token: accountToken, expiresAt: Date.now() - 1 })],
    ['without an expiry', JSON.stringify({ version: 2, token: accountToken })],
    ['of another version', JSON.stringify({ version: 1, token: accountToken, expiresAt: Date.now() + 60_000 })],
    ['with a malformed token', JSON.stringify({ version: 2, token: 'not a token', expiresAt: Date.now() + 60_000 })],
    ['that is not JSON', '{'],
    ['that is empty', 'null'],
  ])('does not use a stored sign-in %s', async (_case, stored) => {
    mod.setExpectedGuild(null);
    account.set(authStoreKey, stored);
    const error = await mod.api.meOrBootstrap().catch((cause: unknown) => cause);
    expect(saveFailureKind(error)).toBe('auth');
    expect(calls).toEqual(['GET /api/me']);
    expect(account.get(authStoreKey)).toBe(stored);
  });

  it('asks for a sign-in when the browser blocks storage', async () => {
    mod.setExpectedGuild(null);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    const error = await mod.api.meOrBootstrap().catch((cause: unknown) => cause);
    expect(saveFailureKind(error)).toBe('auth');
  });

  it('exchanges it once when the page starts loading twice', async () => {
    mod.setExpectedGuild(null);
    tab.set('vozen.ecosystem.dtoken', accountToken);
    const first = new AbortController();
    const cancelled = mod.api.meOrBootstrap({ signal: first.signal }).catch((cause: unknown) => cause);
    const kept = mod.api.meOrBootstrap();
    first.abort();
    await cancelled;
    expect((await kept).guildId).toBe('10');
    expect(count('POST /api/session/vozen')).toBe(1);
  });
});

describe('session on a server that lost Helper or the permission', () => {
  const lost = (guild: string) => (call: string) => (call === 'GET /api/me' && session === guild ? refuse(403, 'guild_not_managed') : undefined);

  it('opens a server that still works', async () => {
    mod.setExpectedGuild(null);
    session = '40';
    answer = lost('40');
    expect((await mod.api.meOrBootstrap()).guildId).toBe('10');
    expect(calls).toEqual(['GET /api/me', 'POST /api/session/vozen', 'GET /api/me']);
  });

  it('tells apart an account that has no server left', async () => {
    mod.setExpectedGuild(null);
    session = '40';
    answer = call => lost('40')(call) ?? (call === 'POST /api/session/vozen' ? refuse(403, 'guild_not_managed') : undefined);
    await expect(mod.api.meOrBootstrap()).rejects.toBeInstanceOf(mod.NoHelperServersError);
    expect(calls).toEqual(['GET /api/me', 'POST /api/session/vozen']);
  });

  it('asks for a sign-in when no account is signed in any more', async () => {
    mod.setExpectedGuild(null);
    session = '40';
    answer = lost('40');
    account.delete(authStoreKey);
    expect(saveFailureKind(await mod.api.meOrBootstrap().catch((cause: unknown) => cause))).toBe('auth');
    expect(calls).toEqual(['GET /api/me']);
  });

  it('stops after one exchange that did not help', async () => {
    mod.setExpectedGuild(null);
    session = '10';
    answer = lost('10');
    await expect(mod.api.meOrBootstrap()).rejects.toMatchObject({ status: 403, code: 'guild_not_managed' });
    expect(calls).toEqual(['GET /api/me', 'POST /api/session/vozen', 'GET /api/me']);
  });

  it('does not move the session under an open panel', async () => {
    session = '20';
    answer = call => (call.startsWith('PUT ') ? refuse(403, 'guild_not_managed') : undefined);
    await expect(save()).rejects.toMatchObject({ code: 'guild_not_managed' });
    expect(calls).toEqual(['PUT /api/config/features/community.levels']);
  });
});
