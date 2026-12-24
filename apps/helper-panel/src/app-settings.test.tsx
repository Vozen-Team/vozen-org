// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import catalogue from '../../../tools/fixtures/helper-features.json';
import App from './App';
import { SUPPORTED_LOCALES, setHelperLocale } from './i18n';
import { installReturnPending, readInstallReturn } from './install-return';

type Json = Record<string, any>;
const guildContext = {
  guildId: '10', name: 'Sample', permissions: '8',
  channels: [{ id: '20', name: 'choose-roles', type: 'text' }, { id: '21', name: 'events', type: 'text' }, { id: '29', name: 'Community', type: 'category' }],
  roles: [{ id: '31', name: 'Gaming', position: 1, manageable: true }, { id: '32', name: 'Events', position: 2, manageable: true }],
  hierarchy: { known: true }, capabilities: { channelSelectors: true, roleSelectors: true, permissionPreflight: true },
};

let root: Root;
let container: HTMLElement;
let calls: Array<{ method: string; path: string; body?: Json }>;

/** Opens the settings of one feature against a synthetic API. `answer` can replace any response. */
async function open(key: string, config: Json, answer: (method: string, path: string, body?: Json, headers?: Json) => unknown = () => undefined, hash = `#/config/${key}`) {
  const feature = { ...(catalogue.features as Json[]).find(item => item.key === key), available: true, enabled: true };
  let revision = 1;
  let saved = config;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const path = new URL(url, 'http://localhost').pathname.replace(/^.*?(?=\/api\/)/, '');
    const body = init.body ? JSON.parse(String(init.body)) as Json : undefined;
    calls.push({ method, path, body });
    const custom = await answer(method, path, body, init.headers as Json);
    if (custom instanceof Response) return custom;
    if (custom !== undefined) return Response.json(custom);
    if (path === '/api/me') return Response.json({ id: 'user', guildId: '10', dbOk: true });
    if (path === '/api/guilds') return Response.json({ guilds: [{ id: '10', name: 'Sample', canManage: true }] });
    if (path === '/api/guild-context') return Response.json(guildContext);
    if (path === '/api/config/features') return Response.json({ guildId: '10', features: [feature] });
    if (path === '/api/quotas') return Response.json({ plan: 'Free', limits: {}, usage: {} });
    if (path === '/api/stats') return Response.json({ guildId: '10', totalCases: 0 });
    if (path.endsWith('/preflight')) return Response.json({ guildId: '10', ok: true, issues: [] });
    if (path === `/api/config/features/${key}`) {
      if (method === 'PUT') { saved = body!.config; revision++; }
      return Response.json({ ...feature, guildId: '10', revision, config: saved, defaults: config });
    }
    return Response.json({}, { status: 503 });
  }));
  window.location.hash = hash;
  await act(async () => { root.render(<App />); });
  await wait(20);
}
const wait = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); });
const saves = () => calls.filter(call => call.method === 'PUT' && call.path.startsWith('/api/config/'));
function field(label: string): HTMLInputElement {
  const found = Array.from(container.querySelectorAll('label.field')).find(item => item.querySelector('b')?.textContent === label);
  if (!found) throw new Error(`No field ${label} in ${Array.from(container.querySelectorAll('label.field b'), item => item.textContent).join(', ')}`);
  return found.querySelector<HTMLInputElement>('input, select, textarea')!;
}
function button(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.trim() === label);
  if (!found) throw new Error(`No button ${label}`);
  return found;
}
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    const prototype = Object.getPrototypeOf(input) as object;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

beforeEach(() => {
  calls = [];
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // jsdom has no dialogs or scrolling, and React reports the custom server list as invalid markup.
  vi.stubGlobal('scrollTo', () => {});
  Object.assign(HTMLDialogElement.prototype, { showModal: () => {}, close: () => {} });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  window.location.hash = '';
  vi.restoreAllMocks();
});

const toast = () => container.querySelector('.panel-toast')?.textContent ?? '';
const reversed = [
  { path: 'xpMax', code: 'xp_range_reversed', message: 'O XP máximo tem de ser igual ou superior ao mínimo.', severity: 'error' },
  { path: 'xpMax', code: 'must_be_at_least_minimum', message: 'Maximum XP must be at least minimum XP.', severity: 'error' },
  { path: 'discord_context', code: 'discord_context_stale', message: 'Refresh the Discord context.', severity: 'warning' },
];

it('explains a refused number with the name of the field, not with the text of the API', async () => {
  await open('community.levels', { xpMin: 15, xpMax: 25 }, (_method, path) =>
    path.endsWith('/preflight') ? { guildId: '10', ok: false, issues: reversed } : undefined);
  await type(field('XP minimum by message'), '40');
  await wait(450);
  expect(saves()).toEqual([]);
  expect(toast()).toContain('Changes not saved. XP maximum by message: Maximum XP cannot be lower than minimum XP.×');
});

it('does not save a number box while it is empty or out of range', async () => {
  await open('community.levels', { xpMin: 15, xpMax: 25 });
  const input = field('XP minimum by message');
  await type(input, '');
  await wait(450);
  expect(input.value).toBe('');
  expect(calls.filter(call => call.method !== 'GET')).toEqual([]);
  await type(input, '20');
  await wait(450);
  expect(saves().map(call => call.body?.config.xpMin)).toEqual([20]);
});

it.each([[15, ['2', '20', '200', '2000']], [150, ['15', '1', '']]])('keeps %s when typing in a number box ends in a number it refuses', async (xpMin, steps) => {
  await open('community.levels', { xpMin, xpMax: 900 });
  const input = field('XP minimum by message');
  for (const text of steps) await type(input, text);
  expect(input.value).toBe(steps.at(-1));
  await leave(input);
  await wait(450);
  expect(input.value).toBe(String(xpMin));
  expect(saves().at(-1)?.body?.config.xpMin ?? xpMin).toBe(xpMin);
});

it('offers only text channels in Quick Setup and explains a refused step', async () => {
  const steps = ['welcome', 'roles', 'moderation', 'protection'].map(key => ({ key, status: 'pending' }));
  await open('support.welcome', { channel: '20', message: 'Hello' }, (method, path) => {
    if (path === '/api/quick-setup') return { guildId: '10', status: 'in_progress', currentStep: 'welcome', revision: 1, steps, createdResources: [] };
    if (method === 'PUT' && path.startsWith('/api/quick-setup/')) return Response.json({ code: 'discord_channel_not_in_guild', message: 'discord_channel_not_in_guild' }, { status: 403 });
  }, '#/quick-setup');
  const channel = field('join channel') as unknown as HTMLSelectElement;
  expect(Array.from(channel.options, option => option.textContent)).toEqual(['Choose a channel', '#choose-roles', '#events']);
  await act(async () => { button('Confirm and apply').click(); });
  expect(toast()).toContain('Choose a channel that still exists in this server.');
});

const nobodyHeld = 'Nobody will be held during a raid yet. In “Join protection”, choose a Quarantine role below Helper’s highest role and set the action to Quarantine.';
/** The real check answers with a warning, not an error, when Anti-raid has no role to hold members with. */
const raidCheck = (body?: Json) => ({ guildId: '10', ok: true, issues: body!.enabled && body!.config.alertOnly === false
  ? [{ path: 'pauseInvites', code: 'quarantine_role_missing', message: 'Nobody will be held.', severity: 'warning' }] : [] });

it('says on the Anti-raid page that nobody can be held without a quarantine role', async () => {
  const config = { joinThreshold: 8, windowSeconds: 20, incidentMinutes: 10, pauseInvites: true, alertOnly: false };
  await open('protection.anti_raid', config, (method, path, body) => path.endsWith('/preflight') ? raidCheck(body)
    : method === 'PUT' ? { key: 'protection.anti_raid', guildId: '10', revision: 2, enabled: body!.enabled, config: body!.config } : undefined);
  await press(container.querySelector<HTMLInputElement>('.spam-activation input')!);
  expect(saves().map(call => call.body!.enabled)).toEqual([false]);
  expect(toast()).toBe('');
  await press(container.querySelector<HTMLInputElement>('.spam-activation input')!);
  expect(saves().map(call => call.body!.enabled)).toEqual([false, true]);
  expect(toast()).toContain(nobodyHeld);
});

it.each([['Hardened', true, true], ['Balanced', true, false], ['Hardened', false, false]])('warns in Quick Setup only when %s cannot hold anybody', async (profile, answers, warned) => {
  const steps = ['welcome', 'roles', 'moderation', 'protection'].map(key => ({ key, status: 'pending' }));
  const state = { guildId: '10', status: 'in_progress', currentStep: 'protection', revision: 1, steps, createdResources: [] };
  await open('protection.antispam', {}, (method, path, body) => {
    if (path === '/api/quick-setup') return state;
    if (path === '/api/quick-setup/steps/protection') return { ...state, revision: 2, steps: steps.map(step => step.key === 'protection' ? { ...step, status: 'applied' } : step) };
    if (path.endsWith('/protection.anti_raid/preflight')) return answers ? raidCheck(body) : Response.json({}, { status: 503 });
    const key = path.match(/^\/api\/config\/features\/([a-z_.]+)$/)?.[1];
    if (key) return { key, guildId: '10', enabled: true, revision: method === 'PUT' ? 2 : 1, config: body?.config ?? {}, defaults: {} };
  }, '#/quick-setup');
  await press(Array.from(container.querySelectorAll('button')).find(item => item.textContent?.startsWith(profile))!);
  await press(button('Confirm and apply'));
  expect(saves().map(call => call.path.split('/').at(-1))).toEqual(['protection.antispam', 'protection.anti_raid']);
  expect(toast()).toContain('applied.');
  expect(toast().includes(nobodyHeld)).toBe(warned);
});

it.each([
  ['a server error', {}, 503, 'Try again to finish.'],
  ['a newer change', { code: 'config_revision_conflict' }, 409, 'The configuration changed in another session. Reload before editing again; your draft is still here.'],
])('says that only anti-spam was saved in Quick Setup after %s', async (_name, answer, code, advice) => {
  const steps = ['welcome', 'roles', 'moderation', 'protection'].map(key => ({ key, status: key === 'protection' ? 'pending' : 'applied' }));
  const state = { guildId: '10', status: 'in_progress', currentStep: 'protection', revision: 1, steps, createdResources: [] };
  let refused = true;
  await open('protection.antispam', {}, (method, path, body) => {
    if (path === '/api/quick-setup') return state;
    if (path === '/api/quick-setup/steps/protection') return { ...state, revision: 2, steps: steps.map(step => ({ ...step, status: 'applied' })) };
    const key = path.match(/^\/api\/config\/features\/([a-z_.]+)$/)?.[1];
    if (method === 'PUT' && key === 'protection.anti_raid' && refused) return Response.json(answer, { status: code });
    if (key) return { key, guildId: '10', enabled: true, revision: method === 'PUT' ? body!.expected_revision + 1 : 5, config: body?.config ?? {}, defaults: {} };
  }, '#/quick-setup');
  await press(button('Confirm and apply'));
  expect(toast()).toContain(`Anti-spam was saved, but anti-raid was not. ${advice}`);
  expect(calls.some(call => call.path === '/api/quick-setup/steps/protection')).toBe(false);
  refused = false;
  await press(button('Confirm and apply'));
  expect(saves().map(call => [call.path.split('.').at(-1), call.body!.expected_revision])).toEqual([['antispam', 5], ['anti_raid', 5], ['antispam', 6], ['anti_raid', 5]]);
  expect(toast()).toContain('Automated protection applied.');
});

it.each([
  ['Not now', 'saved', 'not_started'], ['Not now', 'refused', 'not_started'], ['Exit for now', 'saved', 'in_progress'],
])('%s leaves Quick Setup when the choice is %s', async (label, answer, status) => {
  const steps = ['welcome', 'roles', 'moderation', 'protection'].map(key => ({ key, status: 'pending' }));
  let state = { guildId: '10', status, currentStep: 'welcome', revision: 1, steps, createdResources: [] };
  let release = () => {};
  // Blocked storage: only the page itself can remember that the introduction was shown.
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  await open('support.welcome', { channel: '20' }, async (_method, path) => {
    if (path === '/api/quick-setup') return state;
    if (path !== '/api/quick-setup/dismiss') return undefined;
    await new Promise<void>(resolve => { release = resolve; });
    if (answer === 'refused') return Response.json({}, { status: 503 });
    state = { ...state, status: 'dismissed' };
    return state;
  }, '#/quick-setup');
  await press(button(label));
  expect(button(label).disabled).toBe(true);
  await press(button(label));
  await act(async () => { release(); });
  await wait(20);
  expect(calls.filter(call => call.path === '/api/quick-setup/dismiss')).toHaveLength(1);
  expect(window.location.pathname).toBe('/panel/');
  expect(container.querySelector('.vozen-overview')).not.toBeNull();
  expect(container.querySelector('.quick-setup-page')).toBeNull();
  expect(toast()).toContain('Guided setup remains available in the sidebar.');
});

/** A server whose Premium ended while the RSS alerts were on. The stored settings are hidden, as in the real API. */
async function openLapsed(hash: string, refuse?: Response) {
  const rss = (catalogue.features as Json[]).find(item => item.key === 'social.rss')!;
  const youtube = (catalogue.features as Json[]).find(item => item.key === 'social.youtube')!;
  const locked = { available: true, enabled: false, premium_required: true, premium_unlocked: false };
  let running = true;
  await open('social.rss', {}, (method, path, body) => {
    if (path === '/api/config/features' && method === 'PUT') {
      if (refuse) return refuse;
      running = body!.enabled;
      return { ok: true, guildId: '10', key: body!.key, enabled: body!.enabled, revision: 8, config: { feedUrl: 'https://example.com/feed' } };
    }
    if (path === '/api/config/features') return { guildId: '10', features: [
      { ...rss, ...locked, running_without_premium: running }, { ...youtube, ...locked, running_without_premium: false }] };
    if (path === '/api/config/features/social.rss') return { ...rss, enabled: false, guildId: '10', revision: 0, config: {}, defaults: {},
      premiumRequired: true, premiumUnlocked: false, runningWithoutPremium: running };
  }, hash);
}

it.each([['the catalogue', '#/features'], ['its own page', '#/config/social.rss']])(
  'turns off a feature that kept running after Premium ended, from %s, without touching its settings', async (_place, hash) => {
    await openLapsed(hash);
    expect(container.querySelectorAll('.still-running')).toHaveLength(1);
    expect(container.querySelector('.still-running')!.textContent).toContain('Still running');
    await press(button('Turn off'));
    expect(calls.filter(call => call.method === 'PUT')).toEqual([{ method: 'PUT', path: '/api/config/features', body: { key: 'social.rss', enabled: false } }]);
    expect(container.querySelector('.still-running')).toBeNull();
    expect(toast()).toContain('was turned off.');
    expect(container.querySelector('.feature-premium-link')).not.toBeNull();
  });

it('says why a feature without Premium could not be turned off and keeps the button', async () => {
  await openLapsed('#/config/social.rss', Response.json({ code: 'missing_permission' }, { status: 403 }));
  await press(button('Turn off'));
  expect(container.querySelector('.still-running [role="alert"]')!.textContent).toBe('Discord refused this action. Check the channel and Helper’s permissions.');
  expect(button('Turn off').disabled).toBe(false);
});

const planText = 'Could not check the plan of this server. Try again in a moment.';
const paidSettings: Record<string, Json> = {
  'social.rss': { feedUrl: 'https://example.com/feed' },
  'community.role_panels': { channel: '20', panelTitle: 'Pick your team', selectionMode: 'unique' },
};
/** The plan service does not answer until `api.down` is false; the server does have Premium. */
async function openWithoutPlan(hash: string, key = 'social.rss', answer: (method: string, path: string, body?: Json) => unknown = () => undefined) {
  const api = { down: true };
  const issue = { path: 'plan', code: 'premium_unavailable', message: 'Could not check Vozen Premium.', severity: 'error' };
  const paid = (name: string) => ({ ...(catalogue.features as Json[]).find(item => item.key === name)!, available: true, enabled: !api.down, premium_required: true, premium_unlocked: !api.down,
    running_without_premium: false, issues: api.down ? [issue] : [], health: { status: api.down ? 'dependency_down' : 'ready', operational: !api.down } });
  await open(key, {}, async (method, path, body) => {
    const custom = await answer(method, path, body);
    if (custom !== undefined) return custom;
    if (path === '/api/config/features') return { guildId: '10', features: [paid('social.rss'), paid('community.role_panels'), paid('studio.rank_card'),
      { ...(catalogue.features as Json[]).find(item => item.key === 'community.levels')!, available: true, enabled: true }] };
    const name = path.replace('/api/config/features/', '');
    if (method === 'GET' && Object.hasOwn(paidSettings, name)) return { ...paid(name), guildId: '10', revision: api.down ? 0 : 7, defaults: {},
      config: api.down ? {} : paidSettings[name], premiumRequired: true, premiumUnlocked: !api.down, runningWithoutPremium: false,
      health: { status: api.down ? 'dependency_down' : 'ready', operational: !api.down, issues: api.down ? [issue] : [] } };
  }, hash);
  return api;
}
const buyText = () => /Unlock Vozen Premium|Premium is required|View Premium|Manage Premium|Activate Premium|Customize the card and use/.test(container.querySelector('main')!.textContent!);

it('says that the plan could not be checked in the catalogue, and offers the features again when it answers', async () => {
  const api = await openWithoutPlan('#/features');
  const card = () => container.querySelector('.feature')!;
  expect(card().textContent).toContain(planText);
  expect(card().querySelector('.pill')!.textContent).toBe('Unavailable');
  expect(buyText()).toBe(false);
  expect(calls.some(call => call.path.includes('premium'))).toBe(false);
  api.down = false;
  await press(card().querySelector('button')!);
  expect(card().textContent).not.toContain(planText);
  expect(card().querySelector('button')!.textContent).toBe('Configure');
});

it('opens the saved settings of a paid feature once the plan can be checked again', async () => {
  const api = await openWithoutPlan('#/config/social.rss');
  expect(container.querySelector('main')!.textContent).toContain(planText);
  expect(buyText()).toBe(false);
  await press(button('Try again'));
  expect(container.querySelector('main')!.textContent).toContain(planText);
  api.down = false;
  await press(button('Try again'));
  await wait(20);
  expect(container.querySelector('main')!.textContent).not.toContain(planText);
  expect(Array.from(container.querySelectorAll('input'), input => input.value)).toContain('https://example.com/feed');
});

it('never asks for Premium when the plan stops answering between the list and the page of a feature', async () => {
  const api = await openWithoutPlan('#/config/social.rss', 'social.rss', (_method, path) => {
    if (path === '/api/config/features') return { guildId: '10', features: [{ ...(catalogue.features as Json[]).find(item => item.key === 'social.rss')!,
      available: true, enabled: true, premium_required: true, premium_unlocked: true, issues: [], health: { status: 'ready', operational: true } }] };
  });
  expect(api.down).toBe(true);
  expect(container.querySelector('main')!.textContent).toContain(planText);
  expect(buyText()).toBe(false);
  expect(button('Try again')).toBeTruthy();
});

it('does not offer Premium for the level card or in Quick Setup while the plan is unknown', async () => {
  await openWithoutPlan('#/config/community.levels', 'community.levels');
  expect(container.querySelector('.levels-settings__card-info')!.textContent).toContain(planText);
  expect(buyText()).toBe(false);
  for (const [status, currentStep] of [['in_progress', 'roles'], ['completed', null]]) {
    await act(async () => { root.unmount(); });
    root = createRoot(container);
    const steps = ['welcome', 'roles', 'moderation', 'protection'].map(key => ({ key, status: currentStep ? 'pending' : 'applied' }));
    await openWithoutPlan('#/quick-setup', 'community.role_panels', (_method, path) => path === '/api/quick-setup'
      ? { guildId: '10', status, currentStep, revision: 1, steps, createdResources: [] } : undefined);
    expect(container.querySelector('.quick-setup-page')!.textContent!.includes(planText)).toBe(Boolean(currentStep));
    expect(container.querySelector('.premium-panel')).toBeNull();
    expect(buyText()).toBe(false);
  }
});

it.each([['before the list of features', false], ['between the list and the settings', true]])('applies Quick Setup over the saved role panel after the plan stopped answering %s', async (_case, listed) => {
  const steps = ['welcome', 'roles', 'moderation', 'protection'].map(key => ({ key, status: 'pending' }));
  const state = { guildId: '10', status: 'in_progress', currentStep: 'roles', revision: 1, steps, createdResources: [] };
  const rolePanels = (catalogue.features as Json[]).find(item => item.key === 'community.role_panels')!;
  const api = await openWithoutPlan('#/quick-setup', 'community.role_panels', (_method, path) => {
    if (path === '/api/quick-setup' || path === '/api/quick-setup/steps/roles') return state;
    if (listed && path === '/api/config/features') return { guildId: '10', features: [{ ...rolePanels, available: true, enabled: true, premium_required: true, premium_unlocked: true, issues: [] }] };
  });
  const retries = () => Array.from(container.querySelectorAll('button')).filter(item => item.textContent?.trim() === 'Try again');
  await type(field('Role names'), 'Staff');
  for (const down of [true, false]) {
    expect(button('Confirm and apply').disabled).toBe(true);
    expect(retries()).toHaveLength(1);
    api.down = down;
    await press(retries()[0]);
  }
  expect(retries()).toHaveLength(0);
  await press(button('Confirm and apply'));
  const sent = calls.filter(call => call.path === '/api/quick-setup/steps/roles');
  expect(sent).toHaveLength(1);
  expect(sent[0].body!.config).toMatchObject({ channel: '20', panelTitle: 'Pick your team', selectionMode: 'unique', roleNames: 'Staff' });
});

it('keeps the typed name while the bot profile checks the plan again', async () => {
  let down = true;
  const profile = () => ({ guildId: '10', nick: '', avatarUrl: null, bannerUrl: null, customAvatar: false, customBanner: false, canEditImages: !down, premiumUnavailable: down });
  await open('support.welcome', {}, (method, path) => path === '/api/guilds/10/bot-profile'
    ? method === 'GET' ? profile() : Response.json({ code: 'premium_unavailable' }, { status: 503 }) : undefined, '#/bot-profile');
  const text = () => container.querySelector('.helper-bot-profile')!.textContent!;
  expect(text()).toContain(planText);
  expect(text()).not.toContain('require Premium');
  const name = container.querySelector<HTMLInputElement>('#helperProfileNick')!;
  await type(name, 'My Helper');
  await press(button('Apply profile'));
  expect(container.querySelector('.tts-profile-status')!.textContent).toBe(planText);
  down = false;
  await press(button('Try again'));
  expect(text()).not.toContain(planText);
  expect(text()).toContain('Select the banner or avatar to change it.');
  expect(name.value).toBe('My Helper');
});

it.each([
  ['management.custom_commands', '/api/custom-commands', 'commands'], ['management.workflows', '/api/workflows', 'automations'],
])('reads the limits of %s again after saving, and custom commands wait for the stored switch', async (key, path, word) => {
  const feature = { ...(catalogue.features as Json[]).find(item => item.key === key)!, available: true };
  let enabled = false;
  let release = () => {};
  await open(key, {}, async (method, called, body) => {
    if (called === '/api/config/features') return { guildId: '10', features: [{ ...feature, enabled }] };
    if (called === path) return { commands: [], workflows: [], enabled, limit: enabled ? 30 : 5, maxWorkflows: enabled ? 30 : 5, maxResponseLength: 500, maxReplyLength: 500 };
    if (called !== `/api/config/features/${key}`) return undefined;
    if (method === 'PUT') { await new Promise<void>(resolve => { release = resolve; }); enabled = body!.enabled; }
    return { ...feature, enabled, guildId: '10', revision: enabled ? 2 : 1, config: {}, defaults: {} };
  });
  const custom = key === 'management.custom_commands';
  const name = field(custom ? 'New command' : 'Name');
  expect(name.disabled).toBe(true);
  expect(container.textContent).toContain(`0/5 ${word} used`);
  await press(container.querySelector<HTMLInputElement>('.spam-activation input')!);
  expect(name.disabled).toBe(custom);
  await act(async () => { release(); });
  await wait(20);
  expect(name.disabled).toBe(false);
  expect(container.textContent).toContain(`0/30 ${word} used`);
});

it('lets a server over the Free limit switch and delete its automations, and only refuses a new one', async () => {
  const feature = { ...(catalogue.features as Json[]).find(item => item.key === 'management.workflows')!, available: true, enabled: true, premium_required: false, premium_unlocked: true };
  const workflows = [1, 2, 3, 4].map(id => ({ id, name: `Rule ${id}`, trigger: 'message', condition: 'hi', action: 'reply', payload: 'Hello', enabled: true }));
  await open('management.workflows', {}, (method, path) => {
    if (path === '/api/config/features') return { guildId: '10', features: [feature] };
    if (path === '/api/config/features/management.workflows') return { ...feature, guildId: '10', revision: 1, config: {}, defaults: {} };
    if (path === '/api/workflows') return method === 'GET'
      ? { workflows, enabled: true, planLimit: 3, maxWorkflows: 3, maxReplyLength: 500 }
      : Response.json({ code: 'workflow_quota_exceeded' }, { status: 429 });
    if (path.startsWith('/api/workflows/')) return { ok: true };
  });
  const rules = () => Array.from(container.querySelectorAll<HTMLElement>('[aria-label="Workflows"] .template-row'));
  const inRule = (index: number, label: string) => Array.from(rules()[index].querySelectorAll('button')).find(item => item.textContent === label)!;
  expect(container.textContent).toContain('4/3 automations used');
  await type(field('Name'), 'Rule 5');
  await type(field('Response'), 'Hello');
  await press(button('Add automation'));
  expect(container.textContent).toContain('You have reached the limit of your plan. Delete one or upgrade to add more.');
  expect(rules()).toHaveLength(4);
  await press(inRule(0, 'Disable'));
  expect(inRule(0, 'Enable')).toBeTruthy();
  await press(inRule(1, 'Delete'));
  expect(rules()).toHaveLength(3);
  expect(container.textContent).toContain('3/3 automations used');
});

it('starts the automations with the largest plan limit instead of the 10 the API answers', async () => {
  const feature = { ...(catalogue.features as Json[]).find(item => item.key === 'management.workflows')!, available: true };
  let enabled = false;
  await open('management.workflows', {}, (method, path, body) => {
    if (path === '/api/config/features') return { guildId: '10', features: [{ ...feature, enabled }] };
    if (path === '/api/workflows') return { workflows: [], enabled, planLimit: 25, maxWorkflows: 25, maxReplyLength: 1000 };
    if (path !== '/api/config/features/management.workflows') return undefined;
    if (method === 'PUT') enabled = body!.enabled;
    return { ...feature, enabled, guildId: '10', revision: enabled ? 2 : 1, config: {}, defaults: { maxWorkflows: 10, maxReplyLength: 1000, allowMentions: false } };
  });
  await press(container.querySelector<HTMLInputElement>('.spam-activation input')!);
  await wait(20);
  const sent = calls.find(call => call.method === 'PUT' && call.path === '/api/config/features/management.workflows')!;
  expect(sent.body!.config).toEqual({ maxWorkflows: 25, maxReplyLength: 1000, allowMentions: false });
});

it('keeps the automation limit a server already saved, and says where to change it when it is the one reached', async () => {
  const feature = { ...(catalogue.features as Json[]).find(item => item.key === 'management.workflows')!, available: true, enabled: true };
  const saved = { maxWorkflows: 1, maxReplyLength: 1000, allowMentions: false };
  const workflows = [{ id: 1, name: 'Rule 1', trigger: 'message', condition: 'hi', action: 'reply', payload: 'Hello', enabled: true }];
  await open('management.workflows', saved, (method, path) => {
    if (path === '/api/config/features') return { guildId: '10', features: [feature] };
    if (path === '/api/config/features/management.workflows') return { ...feature, guildId: '10', revision: 1, config: saved, defaults: { ...saved, maxWorkflows: 10 } };
    if (path === '/api/workflows') return method === 'GET'
      ? { workflows, enabled: true, planLimit: 25, maxWorkflows: 1, maxReplyLength: 1000 }
      : Response.json({ code: 'workflow_quota_exceeded' }, { status: 429 });
  });
  expect(field('Maximum workflows').value).toBe('1');
  await type(field('Name'), 'Rule 2');
  await type(field('Response'), 'Hello');
  await press(button('Add automation'));
  expect(container.textContent).toContain('This server has its own limit of 1. To add more, change "Maximum workflows" on this page. Your plan allows up to 25.');
  expect(container.textContent).not.toContain('upgrade to add more');
});

const newsFeed = { id: 4, featureKey: 'social.rss', feedUrl: 'https://example.com/news', targetChannelId: '20', messageTemplate: 'News', mention: '', enabled: true, intervalSeconds: 900, nextPollAt: 0, failureCount: 0 };
const podcastFeed = { ...newsFeed, id: 5, featureKey: 'social.podcasts', feedUrl: 'https://example.com/podcast', targetChannelId: '21', messageTemplate: 'Episode' };
/** The RSS alerts are on; `rows` are the stored feeds and Podcasts has no settings of its own. */
async function openFeed(key: string, rows: () => Json[], answer: (method: string, path: string, body?: Json) => unknown = () => undefined) {
  const feature = { ...(catalogue.features as Json[]).find(item => item.key === key)!, available: true, enabled: key === 'social.rss' };
  const empty = { feedUrl: '', targetChannelId: '', messageTemplate: '', mention: '', intervalSeconds: 900 };
  await open(key, empty, async (method, path, body) => {
    const custom = await answer(method, path, body);
    if (custom !== undefined) return custom;
    if (path === '/api/config/features') return { guildId: '10', features: [feature] };
    if (path === '/api/config/rss') return { guildId: '10', subscriptions: rows() };
    if (path === `/api/config/features/${key}` && method === 'GET') return { ...feature, guildId: '10', revision: 1, config: empty, defaults: empty };
  });
}
const feedUrl = () => container.querySelector<HTMLInputElement>('input[type="text"], input[type="url"]')!;
const featureSwitch = () => container.querySelector<HTMLInputElement>('.spam-activation input')!;

it.each([
  ['social.rss', 'only the news feed', [newsFeed], newsFeed.feedUrl, true, '4'],
  ['social.podcasts', 'only the news feed', [newsFeed], '', false, undefined],
  ['social.podcasts', 'both feeds', [newsFeed, podcastFeed], podcastFeed.feedUrl, true, '5'],
])('shows in %s its own feed when the server has %s', async (key, _name, rows, url, enabled, checked) => {
  await openFeed(key, () => rows);
  expect(feedUrl().value).toBe(url);
  expect(featureSwitch().checked).toBe(enabled);
  expect(calls.map(call => call.path.match(/^\/api\/config\/rss\/(\d+)\/health$/)?.[1]).filter(Boolean)).toEqual(checked ? [checked] : []);
});

it('sends the Podcasts test to the podcast feed, not to the news feed', async () => {
  let rows: Json[] = [newsFeed];
  await openFeed('social.podcasts', () => rows, (method, path, body) => {
    if (method === 'PUT' && path === '/api/config/features/social.podcasts') {
      rows = [newsFeed, podcastFeed];
      return { key: 'social.podcasts', guildId: '10', revision: 2, enabled: body!.enabled, config: body!.config };
    }
    if (method === 'POST' && path.startsWith('/api/config/rss/')) return { delivered: true };
  });
  await type(feedUrl(), podcastFeed.feedUrl);
  await wait(450);
  await press(button('Send a test to Discord'));
  expect(calls.filter(call => call.method === 'POST' && call.path.startsWith('/api/config/rss/')).map(call => call.path.split('/')[4])).toEqual(['5']);
});

it('says that the server already has this source instead of asking to reload the settings', async () => {
  await openFeed('social.podcasts', () => [newsFeed], (method, path) => method === 'PUT' && path === '/api/config/features/social.podcasts'
    ? Response.json({ code: 'rss_subscription_exists', message: 'rss_subscription_exists' }, { status: 409 }) : undefined);
  await type(feedUrl(), newsFeed.feedUrl);
  await wait(450);
  expect(toast()).toContain('Changes not saved. This server already has an alert for this source.');
  expect(() => button('Reload latest settings')).toThrow();
  expect(button('Discard my changes')).toBeTruthy();
});

it('explains how to write a highlight emoji that was refused, and saves the code of a server emoji', async () => {
  await open('community.starboard', { emoji: '⭐', threshold: 3, channel: '20' }, (_method, path, body) => path.endsWith('/preflight') && body?.config?.emoji === ':star:'
    ? { guildId: '10', ok: false, issues: [{ path: 'emoji', code: 'invalid_emoji', message: 'Use one emoji.', severity: 'error' }] } : undefined);
  const puts = () => calls.filter(call => call.method === 'PUT');
  const emoji = field('Reaction emoji');
  await type(emoji, ':star:');
  await wait(450);
  expect(toast()).toContain('Reaction emoji: Use one emoji, such as ⭐.');
  expect(puts()).toHaveLength(0);
  const code = '<a:a_server_emoji_with_a_long_name_1:123456789012345678>';
  await type(emoji, code);
  await wait(450);
  expect(puts().at(-1)!.body!.config.emoji).toBe(code);
});

it('sends the role names of the chosen starting point in Quick Setup', async () => {
  const steps = ['welcome', 'roles', 'moderation', 'protection'].map(key => ({ key, status: 'pending' }));
  const state = { guildId: '10', status: 'in_progress', currentStep: 'roles', revision: 1, steps, createdResources: [] };
  await open('community.role_panels', {}, (_method, path) => path === '/api/quick-setup' || path === '/api/quick-setup/steps/roles' ? state : undefined, '#/quick-setup');
  expect(field('Role names').value).toBe('Announcements, Events, News');
  await type(field('Role names'), 'Staff');
  await press(button('Interests'));
  expect(field('Role names').value).toBe('Staff');
  await type(field('Role names'), '');
  await press(button('Languages'));
  expect(field('Role names').value).toBe('English, Português, Español, Français');
  await press(button('Confirm and apply'));
  const sent = calls.find(call => call.path === '/api/quick-setup/steps/roles')!.body!.config;
  expect([sent.template, sent.roleNames]).toEqual(['languages', 'English, Português, Español, Français']);
});

/** The last page of Quick Setup, on a server with or without Premium. */
async function finishedSetup(statuses: string[], premium: boolean) {
  const steps = ['welcome', 'roles', 'moderation', 'protection'].map((key, index) => ({ key, status: statuses[index] }));
  const rankCard = { ...(catalogue.features as Json[]).find(item => item.key === 'studio.rank_card'), available: true, enabled: true, premium_required: true, premium_unlocked: premium };
  await open('studio.rank_card', {}, (_method, path) => path === '/api/quick-setup' ? { guildId: '10', status: 'completed', currentStep: null, revision: 5, steps, createdResources: [] }
    : path === '/api/config/features' ? { guildId: '10', features: [rankCard] } : undefined, '#/quick-setup');
  return container.querySelector<HTMLElement>('.quick-setup-complete')!;
}

it('offers only what Premium adds at the end of Quick Setup, and not to a server that has it', async () => {
  const page = await finishedSetup(['applied', 'skipped', 'skipped', 'skipped'], false);
  expect(page.textContent).toContain('SERVER READY');
  expect(Array.from(page.querySelectorAll('.premium-card'), card => [card.querySelector('b')!.textContent, card.querySelector('p')!.textContent])).toEqual([
    ['Custom XP cards', 'Create the level card with your server identity.'],
    ['Tickets advanced', 'Up to 10 ticket panels.'],
    ['Automations', 'Up to 25 automations.'],
  ]);
  await act(async () => { root.unmount(); });
  root = createRoot(container);
  expect((await finishedSetup(['applied', 'applied', 'applied', 'applied'], true)).querySelector('.premium-panel')).toBeNull();
});

it('does not call a server ready when every step of Quick Setup was skipped, and links to each page', async () => {
  const page = await finishedSetup(['skipped', 'skipped', 'skipped', 'skipped'], false);
  expect(page.querySelector('h2')!.textContent).toBe('Setup skipped.');
  expect(page.querySelector('h2 + p')!.textContent).toBe('You can configure each area from here.');
  expect(page.textContent).not.toContain('SERVER READY');
  const links = Array.from(page.querySelectorAll<HTMLAnchorElement>('.setup-summary a'));
  expect(links.map(link => [link.textContent, link.pathname])).toEqual([
    ['Welcome newcomers', '/panel/welcome/'], ['Let members choose roles', '/panel/roles/'],
    ['Basic moderation', '/panel/moderation/'], ['Automated protection', '/panel/antispam/'],
  ]);
  await press(links[2]);
  expect(window.location.pathname).toBe('/panel/moderation/');
  expect(container.querySelector('.quick-setup-page')).toBeNull();
});

it('reloads the whole page when the session moved to another server', async () => {
  await open('community.levels', { xpMin: 15, xpMax: 25 }, method =>
    method === 'PUT' ? Response.json({ code: 'guild_changed', message: 'guild_changed' }, { status: 409 }) : undefined);
  await type(field('XP minimum by message'), '20');
  await wait(450);
  expect(saves()).toHaveLength(1);
  expect(toast()).toContain('Changes not saved. This page was opened for another server. Reload it to continue.');
  expect(() => button('Reload latest settings')).toThrow();
  const before = calls.length;
  const reload = vi.fn();
  const { href, hash, pathname, search } = window.location;
  vi.stubGlobal('location', { href, hash, pathname, search, reload });
  await act(async () => { button('Reload page').click(); });
  expect(reload).toHaveBeenCalledTimes(1);
  expect(calls).toHaveLength(before);
  const leaving = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leaving);
  expect(leaving.defaultPrevented).toBe(false);
});

const games = { message_id: '100', channel_id: '20', title: 'Games', description: 'Pick a game.', role_ids: ['31'], selection_mode: 'multiple', remove_on_unselect: true };
const events = { message_id: '200', channel_id: '21', title: 'Events', description: 'Pick an event.', role_ids: ['32'], selection_mode: 'unique', remove_on_unselect: false };
/** Publishing a role panel gives it a new message and raises the revision of the settings, as the real API does. */
async function openRolePanels(...published: Json[]) { return openRolePanelsWith('ready', published); }
async function openRolePanelsWith(health: string, published: Json[]) {
  const feature = (catalogue.features as Json[]).find(item => item.key === 'community.role_panels')!;
  const api = { panels: published, broken: false, refused: false, refusal: 'discord_role_panel_publish_failed' };
  let config: Json = { channel: '20', roleIds: ['31'], panelTitle: 'Games', panelDescription: 'Pick a game.', maxRoles: 5, selectionMode: 'multiple', removeOnUnselect: true };
  let revision = 1;
  let message = 900;
  const store = (body: Json) => ({ message_id: String(++message), channel_id: body.channel, title: body.title, description: body.description,
    role_ids: body.roleIds, selection_mode: body.selectionMode, remove_on_unselect: body.removeOnUnselect });
  await open('community.role_panels', config, (method, path, body) => {
    const id = path.match(/^\/api\/role-panels\/(\d+)/)?.[1];
    if (path === '/api/config/features') return { guildId: '10', features: [{ ...feature, enabled: true, health: { status: health, operational: health === 'ready' } }] };
    // The API refuses an empty list of roles, but accepts settings that do not have one yet.
    if (path.endsWith('/preflight') && body!.config.roleIds?.length === 0)
      return { guildId: '10', ok: false, issues: [{ path: 'roleIds', code: 'invalid_role_ids', message: 'Choose between one and five valid Discord roles.', severity: 'error' }] };
    if (path === '/api/config/features/community.role_panels/repair') return { ...feature, enabled: true, guildId: '10', revision: ++revision, config, discordApply: null };
    if (api.refused && path.startsWith('/api/role-panels') && method !== 'GET') return Response.json({ code: api.refusal }, { status: 502 });
    if (path === '/api/config/features/community.role_panels') {
      if (api.broken) return Response.json({}, { status: 503 });
      if (method === 'PUT') {
        if (body!.expected_revision !== revision) return Response.json({ code: 'feature_revision_conflict' }, { status: 409 });
        config = body!.config; revision++;
      }
      return { ...feature, available: true, enabled: true, guildId: '10', revision, config };
    }
    if (path === '/api/role-panels' && method === 'GET') return { guildId: '10', panels: api.panels };
    if (path === '/api/role-panels') { const panel = store(body!); api.panels = [...api.panels, panel]; return { messageId: panel.message_id, config, revision: ++revision }; }
    if (id && method === 'DELETE') { api.panels = api.panels.filter(panel => panel.message_id !== id); return { ok: true, messageId: id }; }
    if (id && path.endsWith('/repair')) {
      const next = String(++message);
      api.panels = api.panels.map(panel => panel.message_id === id ? { ...panel, message_id: next } : panel);
      return { ok: true, messageId: next, config };
    }
    if (id) {
      const panel = store(body!);
      api.panels = [panel, ...api.panels.filter(item => item.message_id !== id)];
      return { ok: true, messageId: panel.message_id, config, revision: ++revision };
    }
    return undefined;
  });
  return api;
}
async function leave(input: HTMLElement) {
  await act(async () => { input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
  await wait(30);
}
async function press(target: HTMLElement) {
  await act(async () => { target.click(); });
  await wait(30);
}
async function leavePageAndReturn() {
  const { hash } = window.location;
  for (const next of ['#/features', hash || '#/config/community.role_panels']) {
    window.location.hash = next;
    await wait(60);
    expect(container.querySelector('.role-panel-manager') === null).toBe(next === '#/features');
  }
}
function onPanel(title: string, label: string): HTMLButtonElement {
  const row = Array.from(container.querySelectorAll('.role-panel-manager .template-row')).find(item => item.querySelector('b')?.textContent === title);
  return Array.from(row!.querySelectorAll('button')).find(item => item.textContent === label)!;
}
const writes = () => calls.filter(call => call.method !== 'GET' && !call.path.endsWith('/preflight'));
const role = (name: string) => Array.from(container.querySelectorAll('label')).find(item => item.textContent?.includes(`@${name}`))!.querySelector('input')!;

it('keeps the change after the session expired and saves it once the account is signed in again', async () => {
  let session: 'open' | 'expired' | 'renewed' = 'open';
  let guild = '10';
  const account = 'vozen.ecosystem.auth.v2';
  localStorage.removeItem(account);
  await open('community.levels', { xpMin: 15, xpMax: 25 }, (_method, path, body) => {
    if (path === '/api/session/vozen') { session = 'renewed'; guild = '99'; return { ok: true }; }
    if (session === 'expired') return Response.json({ code: 'unauthenticated', message: 'unauthenticated' }, { status: 401 });
    if (path === '/api/session/switch') { guild = body!.guild_id; return { ok: true, guildId: guild }; }
    return path === '/api/me' ? { id: 'user', guildId: guild, dbOk: true } : undefined;
  });
  session = 'expired';
  await type(field('XP minimum by message'), '20');
  await wait(500);
  expect(toast()).toContain('Changes not saved. Your session expired. Sign in again.');
  expect(field('XP minimum by message').value).toBe('20');
  expect(() => button('Try again')).toThrow();
  const signIn = Array.from(container.querySelectorAll('a')).find(item => item.textContent === 'Sign in again')!;
  expect(signIn.getAttribute('href')).toBe('/account/');
  expect(signIn.target).toBe('_blank');
  signIn.addEventListener('click', event => event.preventDefault());
  await act(async () => { signIn.click(); });
  // Signing in elsewhere already started a session, on the first server of the account.
  localStorage.setItem(account, JSON.stringify({ version: 2, token: 'a'.repeat(40), expiresAt: Date.now() + 60_000 }));
  session = 'renewed';
  guild = '99';
  await act(async () => { button('Try again').click(); });
  await wait(50);
  localStorage.removeItem(account);
  expect(guild).toBe('10');
  expect(saves().map(call => [call.path, call.body?.config.xpMin])).toEqual([['/api/config/features/community.levels', 20]]);
  expect(toast()).toBe('');
  expect(field('XP minimum by message').value).toBe('20');
});

it('saves the change when the person signs in in another tab and keeps typing', async () => {
  let session: 'open' | 'expired' | 'renewed' = 'open';
  let guild = '10';
  localStorage.removeItem('vozen.ecosystem.auth.v2');
  await open('community.levels', { xpMin: 15, xpMax: 25 }, (_method, path, body, headers) => {
    if (session === 'expired') return Response.json({ code: 'unauthenticated', message: 'unauthenticated' }, { status: 401 });
    if (path === '/api/session/switch') { guild = body!.guild_id; return { ok: true, guildId: guild }; }
    if ((headers?.['X-Vozen-Guild'] ?? guild) !== guild) return Response.json({ code: 'guild_changed', message: 'guild_changed' }, { status: 409 });
    return path === '/api/me' ? { id: 'user', guildId: guild, dbOk: true } : undefined;
  });
  session = 'expired';
  await type(field('XP minimum by message'), '20');
  await wait(500);
  expect(toast()).toContain('Your session expired. Sign in again.');
  // The other tab started a session on the first server of the account.
  session = 'renewed';
  guild = '99';
  await type(field('XP minimum by message'), '21');
  await wait(500);
  expect(toast()).toBe('');
  expect(guild).toBe('10');
  expect(saves().map(call => call.body?.config.xpMin)).toEqual([21]);
  expect(() => button('Reload page')).toThrow();
});

it('remembers the page when it sends a signed-out person to the account', async () => {
  sessionStorage.removeItem('vozen.returnTo');
  window.history.replaceState(null, '', '/panel/welcome/?category=support');
  await open('support.welcome', {}, () => Response.json({ code: 'unauthenticated', message: 'unauthenticated' }, { status: 401 }), '');
  await wait(300);
  const page = sessionStorage.getItem('vozen.returnTo');
  sessionStorage.removeItem('vozen.returnTo');
  window.history.replaceState(null, '', '/');
  expect(page).toBe('/panel/welcome/');
});

const unavailable = (code = 'temporary_failure') => Response.json({ code, message: code }, { status: 503 });
const metric = (label: string) => Array.from(container.querySelectorAll('.vozen-overview__metrics div')).find(item => item.querySelector('dt')?.textContent === label)?.querySelector('dd')?.textContent;
const reads = (path: string) => calls.filter(call => call.method === 'GET' && call.path === path).length;

it('recovers a failed part of the page by itself and never calls the plan Free without knowing it', async () => {
  let features = 0;
  let down = true;
  await open('community.levels', {}, (_method, path) => {
    if (path === '/api/config/features' && ++features === 1) return unavailable();
    if (path === '/api/stats' || path === '/api/quotas') return down ? unavailable() : path === '/api/stats' ? { guildId: '10', totalCases: 4 } : { plan: 'Plus', limits: {}, usage: {} };
    return undefined;
  }, '#/');
  expect([metric('Active modules'), metric('Moderation cases'), metric('Current plan')]).toEqual(['—', '—', '—']);
  expect(container.querySelector('.resource-status')).toBeNull();
  await wait(3_100);
  expect([metric('Active modules'), metric('Moderation cases'), metric('Current plan')]).toEqual(['1', '—', 'Unavailable']);
  expect(container.querySelector('.resource-status')?.textContent).toContain('Some information about this server could not be loaded.');
  down = false;
  await act(async () => { button('Try again').click(); });
  await wait(20);
  expect([metric('Moderation cases'), metric('Current plan')]).toEqual(['4', 'Plus']);
  expect(container.querySelector('.resource-status')).toBeNull();
  expect([reads('/api/config/features'), reads('/api/stats'), reads('/api/quotas')]).toEqual([2, 3, 3]);
});

it('counts no active modules when the answer is empty', async () => {
  await open('community.levels', {}, (_method, path) => (path === '/api/config/features' ? { guildId: '10', features: [] } : undefined), '#/');
  expect(metric('Active modules')).toBe('0');
});

it('never shows the modules or the cases of another server when the session moved meanwhile', async () => {
  let moved = false;
  const others = (catalogue.features as Json[]).slice(0, 3).map(item => ({ ...item, available: true, enabled: true }));
  await open('community.levels', {}, (_method, path) => {
    if (path === '/api/config/features') return moved ? { guildId: '77', features: others } : unavailable();
    if (path === '/api/stats') return moved ? { guildId: '77', totalCases: 999 } : unavailable();
    return undefined;
  }, '#/');
  moved = true;
  await wait(3_100);
  const shown = () => [metric('Active modules'), metric('Moderation cases')];
  expect(shown()).toEqual(['—', '—']);
  await press(button('Try again'));
  expect(reads('/api/stats')).toBe(3);
  expect(shown()).toEqual(['—', '—']);
});

it.each([true, false])('opens the server Helper was just added to only when the person comes from adding it: %s', async installed => {
  const last = 'vh_last_guild_user';
  localStorage.setItem(last, '10');
  readInstallReturn(installed ? '?installed=1' : '');
  let session = '20';
  let guildReads = 0;
  await open('community.levels', {}, (_method, path, body) => {
    if (path === '/api/me') return { id: 'user', guildId: session, dbOk: true };
    if (path === '/api/guilds') return ++guildReads === 1 ? unavailable() : { guilds: [{ id: '10', name: 'Old', canManage: true }, { id: '20', name: 'New $& server', canManage: true }] };
    if (path === '/api/session/switch') { session = body!.guild_id as string; return { ok: true }; }
    return undefined;
  }, '#/');
  await act(async () => { button('Try again').click(); });
  await wait(20);
  const switches = calls.filter(call => call.path === '/api/session/switch').map(call => call.body?.guild_id);
  const notice = container.querySelector('.panel-toast')?.textContent ?? '';
  expect(switches).toEqual(installed ? [] : ['10']);
  expect(localStorage.getItem(last)).toBe(installed ? '20' : '10');
  if (installed) expect(notice).toContain('Helper was added to New $& server.');
  else expect(notice).toBe('');
  expect(installReturnPending()).toBe(false);
  localStorage.removeItem(last);
});

it('never puts the settings of another server in the form when the session moved', async () => {
  const feature = (catalogue.features as Json[]).find(item => item.key === 'community.levels')!;
  let guild = '77';
  await open('community.levels', { xpMin: 15, xpMax: 25 }, (method, path) => method === 'GET' && path === '/api/config/features/community.levels'
    ? { ...feature, enabled: true, guildId: guild, revision: 1, config: { xpMin: guild === '10' ? 15 : 99, xpMax: 900 }, defaults: {} } : undefined);
  expect(container.querySelectorAll('label.field')).toHaveLength(0);
  expect(container.querySelector('main')!.textContent).toContain('Could not load this configuration');
  guild = '10';
  await press(button('Retry configuration'));
  expect(field('XP minimum by message').value).toBe('15');
  expect(writes()).toEqual([]);
});

it('never shows the guided setup of another server when the session moved', async () => {
  const steps = ['welcome', 'roles', 'moderation', 'protection'].map(key => ({ key, status: 'applied' }));
  let guild = '77';
  await open('support.welcome', { channel: '20' }, (_method, path) => path === '/api/quick-setup'
    ? { guildId: guild, status: 'in_progress', currentStep: 'welcome', revision: 1, steps, createdResources: [] } : undefined, '#/quick-setup');
  expect(container.querySelector('.quick-setup-page')).toBeNull();
  expect(container.querySelector('main')!.textContent).toContain('Could not load the guided setup');
  guild = '10';
  await press(button('Try again'));
  expect(container.querySelector('.quick-setup-page')).not.toBeNull();
});

it.each([
  ['social.rss', '/api/config/rss', { feedUrl: 'https://example.com/other' }],
  ['social.youtube', '/api/config/youtube', { sourceChannelId: 'UC-other' }],
  ['social.twitch', '/api/config/twitch', { sourceLogin: 'other' }],
  ['social.bluesky', '/api/config/bluesky', { sourceHandle: 'other' }],
])('never puts an alert of another server in the form of %s when the session moved', async (key, path, source) => {
  const alert = { id: 7, targetChannelId: '20', messageTemplate: 'From another server', mention: '', enabled: true, intervalSeconds: 900, ...source };
  for (const guild of ['10', '77']) {
    await open(key, { targetChannelId: '', messageTemplate: 'Ours', mention: '', intervalSeconds: 900 }, (method, asked) =>
      method === 'GET' && asked === path ? { guildId: guild, subscriptions: [alert] } : undefined);
    expect(reads(path)).toBeGreaterThan(0);
    expect(field('Alert message').value).toBe(guild === '10' ? 'From another server' : 'Ours');
    await act(async () => { root.unmount(); });
    root = createRoot(container);
  }
});

it.each([
  ['guild_not_managed', 403, 'You no longer have permission to manage this server.'],
  ['rate_limited', 429, 'Too many requests. Wait a moment and try again.'],
  ['temporary_failure', 503, 'Something went wrong. Try again in a few minutes.'],
])('says why another server cannot be opened after %s, in the list and in the sidebar', async (code, status, reason) => {
  await open('community.levels', {}, (_method, path) => {
    if (path === '/api/guilds') return { guilds: [{ id: '10', name: 'Sample', canManage: true }, { id: '20', name: 'Other', canManage: true }] };
    if (path === '/api/session/switch') return Response.json({ code, message: code }, { status });
    return undefined;
  }, '#/servers');
  const alert = () => container.querySelector('.helper-server-picker [role="alert"]')?.textContent ?? null;
  expect(alert()).toBeNull();
  await press(container.querySelector<HTMLButtonElement>('.dash-server:not(.is-current)')!);
  expect(alert()).toBe(`Could not switch server. ${reason}`);
  const texts = await inEveryLanguage(alert);
  expect(Object.keys(texts).filter(locale => texts[locale].includes('Could not switch server.') || texts[locale].includes(reason))).toEqual(['en']);

  window.location.hash = '#/features';
  await wait(60);
  expect(toast()).toBe('');
  await type(container.querySelector<HTMLInputElement>('.workspace-server-picker select')!, '20');
  await wait(30);
  expect(toast()).toBe(`Could not switch server. ${reason}×`);

  window.location.hash = '#/servers';
  await wait(60);
  expect(alert()).toBeNull();
});

it('does not replace the level card with the default one when it arrives after an edit', async () => {
  const card = { font: 'system', primary_color: '#123456', text_color: '#ffffff', background_color: '#000000', overlay_opacity: 0.5, background_preset: null, background_url: null, background_data: null, avatar_ring_color: '#ffffff', avatar_ring_width: 4 };
  let cards = 0;
  let puts = 0;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  await open('community.levels', { xpMin: 15, xpMax: 25 }, (method, path) => {
    if (path === '/api/studio/rank-card') return ++cards === 1 ? unavailable() : { guildId: '10', config: card };
    if (path === '/api/config/features') return { guildId: '10', features: [
      { ...(catalogue.features as Json[]).find(item => item.key === 'community.levels'), available: true, enabled: true },
      { key: 'studio.rank_card', label: 'Rank card', category: 'studio', available: true, premium_unlocked: true },
    ] };
    return method === 'PUT' && ++puts === 1 ? unavailable() : undefined;
  });
  await type(field('XP minimum by message'), '20');
  await wait(3_100);
  expect(cards).toBe(2);
  await act(async () => { button('Try again').click(); });
  await wait(20);
  expect(saves().at(-1)?.body?.config).toMatchObject({ xpMin: 20 });
  expect(saves().at(-1)?.body?.config).not.toHaveProperty('rankCard');
  await type(field('XP minimum by message'), '21');
  await wait(450);
  expect(saves().at(-1)?.body?.config).toMatchObject({ xpMin: 21, rankCard: { primary_color: '#123456' } });
});

it('saves two edits in a row of a role panel when the settings cannot be read again', async () => {
  const api = await openRolePanels(games);
  const load = calls.filter(call => call.path === '/api/config/features/community.role_panels').length;
  for (const title of ['First', 'Second']) {
    await type(field('Panel title'), title);
    await leave(field('Panel title'));
    expect(api.panels.map(panel => panel.title)).toEqual([title]);
  }
  expect(toast()).toBe('');
  expect(calls.filter(call => call.method === 'GET' && call.path === '/api/config/features/community.role_panels')).toHaveLength(load);
});

it('changes only the role panel chosen in the list', async () => {
  const api = await openRolePanels(games, events);
  await type(field('Panel title'), 'Changed');
  await leave(field('Panel title'));
  expect(api.panels).toEqual([games, events]);
  expect(toast()).toContain('In the Published tab, choose Edit on the panel you want to change.');

  const before = writes().length;
  await press(onPanel('Events', 'Edit'));
  expect(container.querySelector('[role="tab"][aria-selected="true"]')!.textContent).toBe('Panel');
  expect(field('Panel title').value).toBe('Events');
  expect(field('Panel description').value).toBe('Pick an event.');
  expect(role('Events').checked).toBe(true);
  expect(role('Gaming').checked).toBe(false);
  await leave(field('Panel title'));
  await wait(450);
  expect(writes()).toHaveLength(before);
  expect(toast()).toBe('');

  for (const title of ['Meetups', 'Weekly meetups']) {
    await type(field('Panel title'), title);
    await leave(field('Panel title'));
    expect(api.panels).toHaveLength(2);
    expect(api.panels).toContainEqual(games);
    expect(api.panels).toContainEqual({ ...events, title, message_id: expect.any(String) });
  }
});

it('adds a role panel without touching the published ones', async () => {
  const api = await openRolePanels(games, events);
  await press(button('New panel'));
  expect(writes()).toHaveLength(0);
  expect(field('Panel title').value).toBe('Choose your roles');
  expect(role('Gaming').checked).toBe(false);
  await type(field('Panel channel (optional)'), '21');
  await wait(30);
  expect(api.panels).toEqual([games, events]);
  expect(toast()).toBe('');
  expect(container.querySelector('.resource-status')).toBeNull();
  await press(role('Gaming'));
  await press(role('Events'));
  expect(api.panels).toHaveLength(3);
  expect(api.panels).toContainEqual(games);
  expect(api.panels).toContainEqual(events);
  expect(api.panels).toContainEqual(expect.objectContaining({ channel_id: '21', title: 'Choose your roles', role_ids: ['31', '32'] }));
});

it('follows a repaired role panel and never replaces another one after a deletion', async () => {
  const api = await openRolePanels(games, events);
  await press(onPanel('Events', 'Edit'));
  await press(onPanel('Events', 'Repair'));
  await type(field('Panel title'), 'Meetups');
  await leave(field('Panel title'));
  expect(api.panels.map(panel => panel.title).sort()).toEqual(['Games', 'Meetups']);
  await press(onPanel('Meetups', 'Delete'));
  await type(field('Panel title'), 'Back again');
  await leave(field('Panel title'));
  expect(api.panels).toContainEqual(games);
  expect(api.panels.map(panel => panel.title).sort()).toEqual(['Back again', 'Games']);
});

it.each([
  ['Games', 'at once'], ['Events', 'at once'], ['Games', 'after leaving the page'], ['Games', 'after repairing the publication'],
])('does not put the form in the role panel that is left when %s is deleted without choosing Edit, %s', async (deleted, when) => {
  const api = await openRolePanelsWith(when.includes('repairing') ? 'degraded' : 'ready', [games, events]);
  await press(onPanel(deleted, 'Delete'));
  if (when.includes('leaving')) await leavePageAndReturn();
  if (when.includes('repairing')) {
    await press(button('Repair publication'));
    expect(toast()).toContain('The publication was repaired');
    expect(api.panels[0].message_id).not.toBe(events.message_id);
  }
  const left = api.panels;
  expect(left.map(panel => panel.title)).toEqual([deleted === 'Games' ? 'Events' : 'Games']);
  await type(field('Panel title'), 'Changed');
  await leave(field('Panel title'));
  expect(api.panels).toEqual(left);
  expect(toast()).toContain('In the Published tab, choose Edit on the panel you want to change.');
  await press(onPanel(left[0].title, 'Edit'));
  await type(field('Panel title'), 'Chosen');
  await leave(field('Panel title'));
  expect(api.panels).toEqual([{ ...left[0], title: 'Chosen', message_id: expect.any(String) }]);
});

it('publishes a new role panel after the only one was deleted', async () => {
  const api = await openRolePanels(games);
  await press(onPanel('Games', 'Delete'));
  await type(field('Panel title'), 'Back again');
  await leave(field('Panel title'));
  expect(api.panels).toEqual([{ ...games, title: 'Back again', message_id: expect.any(String) }]);
});

it('edits a role panel made with /rolepanel, whose roles are stored as numbers', async () => {
  const id = '1234567890123456789';
  await open('community.role_panels', { channel: '20', panelTitle: 'Choose your roles', maxRoles: 5, selectionMode: 'multiple', removeOnUnselect: true }, (method, path) => {
    if (path === '/api/guild-context') return { ...guildContext, roles: [{ id, name: 'Gaming', position: 1, manageable: true }] };
    if (path === '/api/role-panels') return new Response(`{"guildId":"10","panels":[{"channel_id":"20","message_id":"100","role_ids":[${id}],"selection_mode":"multiple","title":"Games"}]}`);
    if (path === '/api/role-panels/100' && method === 'PUT') return { ok: true, messageId: '101', config: {}, revision: 3 };
  });
  expect(onPanel('Games', 'Edit').closest('.template-row')!.textContent).toContain('Gaming');
  await press(onPanel('Games', 'Edit'));
  expect(role('Gaming').checked).toBe(true);
  expect(container.textContent).not.toContain('Unavailable resource');
  await type(field('Panel title'), 'Game nights');
  await leave(field('Panel title'));
  expect(calls.filter(call => call.path.endsWith('/preflight')).at(-1)!.body!.config.roleIds).toEqual([id]);
  expect(calls.filter(call => call.path === '/api/role-panels/100').map(call => call.body!.roleIds)).toEqual([[id]]);
});

it('sends a role panel that Discord refused again to the panel that was being edited', async () => {
  const api = await openRolePanels(games, events);
  await press(onPanel('Events', 'Edit'));
  api.refused = true;
  await type(field('Panel title'), 'Meetups');
  await leave(field('Panel title'));
  expect(api.panels).toEqual([games, events]);
  await press(button('Repair publication'));
  expect(toast()).toContain('the Discord publication could not be updated.');
  api.refused = false;
  await press(button('Repair publication'));
  expect(api.panels).toHaveLength(2);
  expect(api.panels).toContainEqual(games);
  expect(api.panels).toContainEqual({ ...events, title: 'Meetups', message_id: expect.any(String) });
  expect(toast()).toContain('The publication was repaired');
  await type(field('Panel title'), 'Weekly meetups');
  await leave(field('Panel title'));
  expect(api.panels.map(panel => panel.title).sort()).toEqual(['Games', 'Weekly meetups']);
});

it.each([
  ['role_panel_quota_exceeded', 'You have reached the limit of your plan.', false],
  ['premium_unavailable', planText, true],
])('explains a new role panel refused with %s, and offers to send it again only when that can help', async (refusal, text, again) => {
  const api = await openRolePanels();
  Object.assign(api, { refused: true, refusal });
  await type(field('Panel title'), 'Meetups');
  await leave(field('Panel title'));
  expect(toast()).toContain(text);
  expect(api.panels).toEqual([]);
  expect(container.textContent!.includes('Repair publication')).toBe(again);
  if (!again) return;
  api.refused = false;
  await press(button('Repair publication'));
  expect(api.panels).toEqual([expect.objectContaining({ title: 'Meetups' })]);
});

it('keeps offering to repair the only role panel while every part of it is changed', async () => {
  const api = await openRolePanels(games);
  api.refused = true;
  await type(field('Panel title'), 'Meetups');
  await leave(field('Panel title'));
  await press(role('Events'));
  await press(role('Gaming'));
  expect(toast()).toContain('the Discord publication could not be updated.');
  expect(api.panels).toEqual([games]);
  api.refused = false;
  await press(button('Repair publication'));
  expect(api.panels).toEqual([{ ...games, title: 'Meetups', role_ids: ['32'], message_id: expect.any(String) }]);
});

it.each([
  ['Delete', false], ['Repair', false], ['Delete', true],
])('sends a refused role panel to its own place after %s in the Published tab (page left before: %s)', async (action, left) => {
  const api = await openRolePanels(games, events);
  await press(onPanel('Events', 'Edit'));
  api.refused = true;
  await type(field('Panel title'), 'Meetups');
  await leave(field('Panel title'));
  api.refused = false;
  if (left) await leavePageAndReturn();
  await press(onPanel('Events', action));
  await press(button('Repair publication'));
  expect(api.panels).toHaveLength(2);
  expect(api.panels).toContainEqual(games);
  expect(api.panels).toContainEqual({ ...events, title: 'Meetups', message_id: expect.any(String) });
  expect(toast()).toContain('The publication was repaired');
});

it('repairs the published role panel as it is, not only the settings', async () => {
  const api = await openRolePanelsWith('degraded', [games]);
  api.refused = true;
  await press(button('Repair publication'));
  expect(toast()).toContain('the Discord publication could not be updated.');
  api.refused = false;
  await press(button('Repair publication'));
  expect(api.panels).toEqual([{ ...games, message_id: expect.any(String) }]);
  expect(api.panels[0].message_id).not.toBe(games.message_id);
  expect(toast()).toContain('The publication was repaired');
});

it('keeps a draft that could not be saved instead of opening another role panel', async () => {
  const api = await openRolePanels(games, events);
  api.broken = true;
  await type(field('Panel title'), 'My draft');
  await press(onPanel('Events', 'Edit'));
  expect(field('Panel title').value).toBe('My draft');
  expect(toast()).toContain('Changes not saved.');
});

it.each(['typing a title', 'choosing a role'])('publishes the role panel when a save that failed after %s is tried again', async change => {
  const api = await openRolePanels(games);
  api.broken = true;
  if (change === 'typing a title') await type(field('Panel title'), 'Meetups');
  else await press(role('Events'));
  await wait(450);
  expect(toast()).toContain('Changes not saved.');
  expect(api.panels).toEqual([games]);
  api.broken = false;
  await press(button('Try again'));
  expect(api.panels).toEqual([{ ...games, message_id: expect.any(String), ...(change === 'typing a title' ? { title: 'Meetups' } : { role_ids: ['31', '32'] }) }]);
  expect(toast()).toBe('');
});

it.each(['save', 'test'])('says that a feed address redirects when the %s is refused', async when => {
  const config = { feedUrl: 'https://example.com/feed', targetChannelId: '20', messageTemplate: '{title}', mention: '', intervalSeconds: 900 };
  const refused = () => Response.json({ code: 'rss_redirect_blocked', message: 'rss_redirect_blocked' }, { status: 502 });
  await open('social.rss', config, (method, path) => {
    if (path === '/api/config/rss' && method === 'GET') return { guildId: '10', subscriptions: [{ id: '7', guildId: '10', enabled: true, ...config }] };
    if (path === '/api/config/rss/7/test' || when === 'save' && method === 'PUT') return refused();
  });
  if (when === 'save') await type(field('Alert message'), 'New: {title}');
  else await press(button('Send a test to Discord'));
  await wait(450);
  expect(toast()).toContain('This address redirects to another one. Open it in your browser, then copy the final address and paste it here.');
});

/** Opens Tickets. `discord` holds what the API says about the panel message after each save or repair. */
async function openTickets(discord: { apply: Json | null; hold?: Promise<void> }, health = 'ready') {
  const listed = (catalogue.features as Json[]).find(item => item.key === 'support.tickets')!;
  const feature: Json = { ...listed, enabled: true, health: { status: health, operational: health === 'ready' },
    schema: { ...listed.schema, sections: listed.schema.sections.map((section: Json) => ({ ...section, fields: [{ key: 'panelChannel', label: 'Ticket panel channel', kind: 'channel' }, ...section.fields] })) } };
  let config: Json = { panelChannel: '20', categoryId: '', staffRole: '', maxOpen: 1, transcriptChannel: '', closeAfterHours: 1, panelTitle: 'Need support?', panelDescription: 'Open a private ticket.' };
  let revision = 1;
  await open('support.tickets', config, (method, path, body) => {
    if (path === '/api/config/features') return { guildId: '10', features: [feature] };
    if (path === '/api/config/features/community.levels') return { ...(catalogue.features as Json[]).find(item => item.key === 'community.levels'), guildId: '10', enabled: true, revision: 1, config: { xpMin: 15, xpMax: 25 } };
    if (path !== '/api/config/features/support.tickets' && !path.endsWith('/repair')) return undefined;
    if (method === 'PUT') config = body!.config;
    if (method !== 'GET') revision++;
    const stored = { ...feature, health: undefined, guildId: '10', config, revision, discordApply: method === 'GET' ? undefined : discord.apply };
    return path.endsWith('/repair') && discord.hold ? discord.hold.then(() => stored) : stored;
  });
}

it('says why a new ticket panel was not published and when the old one is still there', async () => {
  const discord: { apply: Json | null } = { apply: { applied: false, code: 'ticket_panel_quota_reached' } };
  await openTickets(discord);
  await type(field('Panel channel'), '21');
  await wait(30);
  expect(saves().map(call => call.body!.config.panelChannel)).toEqual(['21']);
  expect(toast()).toContain('this server already has as many ticket panels as its plan allows.');
  discord.apply = { applied: true, channelId: '20', messageId: '31', warning: 'ticket_panel_old_panel_not_deleted' };
  await type(field('Panel channel'), '20');
  await wait(30);
  expect(toast()).toContain('The new ticket panel is published, but the old one could not be deleted.');
});

const repairs = () => calls.filter(call => call.path === '/api/config/features/support.tickets/repair').length;
const offersRepair = () => Array.from(container.querySelectorAll('button')).some(item => item.textContent === 'Repair publication');

it('offers to repair a ticket panel that Discord refused until it is published', async () => {
  const discord: { apply: Json | null } = { apply: { applied: false, code: 'ticket_panel_publish_failed' } };
  await openTickets(discord);
  expect(offersRepair()).toBe(false);
  await type(field('Panel channel'), '21');
  await wait(30);
  await press(button('Repair publication'));
  expect(repairs()).toBe(1);
  expect(toast()).toContain('the Discord publication could not be updated.');
  discord.apply = { applied: true, channelId: '21', messageId: '31' };
  await press(button('Repair publication'));
  expect(repairs()).toBe(2);
  expect(toast()).toContain('The publication was repaired');
  expect(offersRepair()).toBe(false);
});

it('does not put repaired settings in the form of another feature', async () => {
  let release = () => {};
  await openTickets({ apply: { applied: true, channelId: '20', messageId: '30' }, hold: new Promise(resolve => { release = resolve; }) }, 'degraded');
  await press(button('Repair publication'));
  window.location.hash = '#/config/community.levels';
  await wait(60);
  expect(field('Minimum XP per message').value).toBe('15');
  release();
  await wait(60);
  await type(field('Minimum XP per message'), '20');
  await wait(450);
  expect(saves().map(call => [call.path, call.body!.config.xpMin, call.body!.config.panelTitle])).toEqual([['/api/config/features/community.levels', 20, undefined]]);
});

it('does not offer a repair when the plan has no ticket panel left', async () => {
  await openTickets({ apply: { applied: false, code: 'ticket_panel_quota_reached' } });
  await type(field('Panel channel'), '21');
  await wait(30);
  expect(toast()).toContain('as many ticket panels as its plan allows.');
  expect(offersRepair()).toBe(false);
});

it('does not say that a publication was repaired when Discord refused it again', async () => {
  const discord: { apply: Json | null } = { apply: { applied: false, code: 'ticket_panel_publish_failed' } };
  await openTickets(discord, 'degraded');
  await press(button('Repair publication'));
  expect(calls.filter(call => call.path === '/api/config/features/support.tickets/repair')).toHaveLength(1);
  expect(toast()).toContain('the Discord publication could not be updated.');
  expect(toast()).not.toContain('repaired');
});

it('turns off a feature whose channel was deleted in Discord', async () => {
  const missing = (severity: string) => [{ path: 'channel', code: 'channel_not_found', severity, message: 'Choose a channel that still exists in this server.' }];
  await open('community.role_panels', { channel: '99', roleIds: ['31'], panelTitle: 'Games', maxRoles: 5, selectionMode: 'multiple' }, (_method, path, body) =>
    path.endsWith('/preflight') ? { guildId: '10', ok: !body!.enabled, issues: missing(body!.enabled ? 'error' : 'warning') } : undefined);
  expect(field('Panel channel (optional)').value).toBe('99');
  await type(field('Panel title'), 'Community games');
  await wait(450);
  expect(saves()).toHaveLength(0);
  expect(toast()).toContain('Panel channel (optional): Choose a channel that still exists in this server.');
  await press(container.querySelector<HTMLInputElement>('.spam-activation input')!);
  expect(saves().map(call => call.body!.enabled)).toEqual([false]);
  expect(saves()[0].body!.config.channel).toBe('99');
  expect(toast()).toBe('');
});

/** Shows the open page in each language and gives the text that `read` finds there. */
async function inEveryLanguage(read: () => string | null | undefined): Promise<Record<string, string>> {
  const texts: Record<string, string> = {};
  try {
    for (const locale of SUPPORTED_LOCALES) {
      await act(async () => { setHelperLocale(locale); });
      texts[locale] = read() ?? '';
    }
  } finally {
    await act(async () => { setHelperLocale('en'); });
  }
  return texts;
}

it('describes Privacy & data as the own data of each member in every language', async () => {
  await open('management.privacy', { allowMemberExport: true, allowMemberErase: true, maxExportBytes: 1000000 }, undefined, '#/features');
  const cards = container.querySelectorAll('.feature.card');
  expect(Array.from(cards, card => card.querySelector('h3')?.textContent)).toEqual(['Privacy & data']);
  const texts = await inEveryLanguage(() => container.querySelector('.feature.card p')?.textContent);
  expect(texts.en).toBe('Control how members view and erase their own data.');
  expect(new Set(Object.values(texts)).size).toBe(SUPPORTED_LOCALES.length);
  // Nothing on this page exports or deletes the data of a whole server.
  const promise = /server|serveur|servidor|sunucu|خادم|伺服器|сервер|서버|export|dışa aktar|صدّ?ر|匯出|экспорт|내보내/i;
  expect(Object.entries(texts).filter(([, text]) => promise.test(text))).toEqual([]);
});

it('says that members can use /privacy while the feature is off, and still saves what they may do', async () => {
  const config = { allowMemberExport: true, allowMemberErase: true, maxExportBytes: 1000000 };
  const feature = (catalogue.features as Json[]).find(item => item.key === 'management.privacy')!;
  await open('management.privacy', config, (method, path) => method === 'GET' && path === '/api/config/features/management.privacy'
    ? { ...feature, guildId: '10', enabled: false, revision: 1, config, defaults: config } : undefined);
  expect(container.querySelector<HTMLInputElement>('.spam-activation input')!.checked).toBe(false);
  const page = await inEveryLanguage(() => container.querySelector('.spam-tab-intro')?.textContent);
  expect(page.en).toContain('Members can always use /privacy in this server, even while this feature is off.');
  expect(new Set(Object.values(page)).size).toBe(SUPPORTED_LOCALES.length);
  expect(Object.values(page).every(text => text.includes('/privacy'))).toBe(true);
  expect(container.textContent).toContain('Helper asks the member to confirm first.');
  expect(container.textContent).not.toContain('no confirmation step');
  await press(Array.from(container.querySelectorAll<HTMLInputElement>('.feature-settings--privacy input[type="checkbox"]'))
    .find(input => input.closest('label')?.textContent?.includes('Allow member erasure'))!);
  await wait(450);
  expect(saves().map(call => [call.body!.enabled, call.body!.config.allowMemberErase])).toEqual([[false, false]]);
});

it('presents the templates as messages of this server, not as a copy for another one, in every language', async () => {
  const promise = /import|içe aktar|استيراد|匯入|импорт|가져오기|export|dışa aktar|تصدير|匯出|экспорт|내보내|another|outro|autre|otro|ander|başka|آخر|其他|друг|다른|modul|módulo|modül|وحد|模組|модул|모듈/i;
  const readable = (texts: Record<string, string>) => {
    expect(new Set(Object.values(texts)).size).toBe(SUPPORTED_LOCALES.length);
    expect(Object.entries(texts).filter(([, text]) => promise.test(text))).toEqual([]);
  };
  await open('management.templates', {}, undefined, '#/features');
  const card = await inEveryLanguage(() => `${container.querySelector('.feature.card h3')?.textContent}: ${container.querySelector('.feature.card p')?.textContent}`);
  expect(card.en).toBe('Message templates: Save messages and reuse them in Welcome on this server.');
  readable(card);
  await act(async () => { root.unmount(); });
  root = createRoot(container);
  await open('management.templates', {}, (_method, path) => path === '/api/studio/templates' ? { guildId: '10', templates: [] } : undefined);
  const page = await inEveryLanguage(() => container.querySelector('.spam-tab-intro')?.textContent);
  expect(page.en).toContain('Save messages to reuse in Welcome on this server.');
  readable(page);
  readable(await inEveryLanguage(() => container.querySelector('.config-section .section-heading')?.textContent));
  expect(container.querySelectorAll('.config-section input[type="checkbox"]')).toHaveLength(0);
});

it('does not say in any language that the message of a template is used for goodbyes', async () => {
  await open('management.templates', {}, (_method, path) => path === '/api/studio/templates' ? { guildId: '10', templates: [] } : undefined);
  const hint = await inEveryLanguage(() => container.querySelector('textarea')?.closest('label')?.querySelector('small')?.textContent);
  expect(hint.en).toBe('Optional content used by welcome and guided-channel templates. Supports {member} and {server}.');
  expect(new Set(Object.values(hint)).size).toBe(SUPPORTED_LOCALES.length);
  expect(Object.entries(hint).filter(([, text]) => /goodbye|farewell|despedida|départ|abschied|ayrılma|المغادرة|離開|прощ|작별/i.test(text))).toEqual([]);
  expect(Object.values(hint).every(text => text.includes('{member}') && text.includes('{server}'))).toBe(true);
});
