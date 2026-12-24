import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as parse5 from 'parse5';

const source = fs.readFileSync('site/js/dashboard-v8.js', 'utf8');
const between = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));
const code = [
  between('  function esc(', '  function token('),
  between('  function showExpiredLogin(', '  function renderMessage('),
  between('  function optionsFor(', '  function showSettingsSection('),
].join('\n');
const settle = () => new Promise(resolve => setImmediate(resolve));

const text = node => node.value ?? (node.childNodes || []).map(text).join('');

// Enough of the DOM for the markup of the dashboard and its one-part selectors.
class Element {
  constructor(node, parent = null) {
    this.attributes = Object.fromEntries((node.attrs || []).map(({ name, value }) => [name, value]));
    this.children = (node.childNodes || []).filter(child => child.tagName).map(child => new Element(child, this));
    this.dataset = Object.fromEntries(Object.entries(this.attributes)
      .filter(([name]) => name.startsWith('data-'))
      .map(([name, value]) => [name.slice(5).replace(/-(\w)/g, (_, letter) => letter.toUpperCase()), value]));
    Object.assign(this, {
      tagName: node.tagName, parent, listeners: {}, isConnected: true, textContent: text(node),
      hidden: 'hidden' in this.attributes, disabled: 'disabled' in this.attributes,
    });
    if (node.tagName === 'select') {
      this.options = this.querySelectorAll('option').map(option => option.attributes.value);
      this.current = (this.querySelector('[selected]') || this.children[0]).attributes.value;
    } else this.current = this.attributes.value || '';
  }
  get value() { return this.current; }
  set value(value) { this.current = !this.options || this.options.includes(value) ? value : ''; }
  get elements() {
    return Object.fromEntries(this.querySelectorAll('[name]').map(field => [field.attributes.name, field]));
  }
  get previousElementSibling() { return this.parent.children[this.parent.children.indexOf(this) - 1]; }
  matches(selector) {
    const [, tag, id, className, name, value] = selector.replace(':not(:disabled)', '')
      .match(/^(\w+)?(?:#([\w-]+))?(?:\.([\w-]+))?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/);
    return (!tag || tag === this.tagName)
      && (!id || id === this.attributes.id)
      && (!className || (this.attributes.class || '').split(' ').includes(className))
      && (!name || name in this.attributes && (value === undefined || value === this.attributes[name]));
  }
  querySelectorAll(selector) {
    return this.children.flatMap(child => [...child.matches(selector) ? [child] : [], ...child.querySelectorAll(selector)]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  closest(selector) { return this.matches(selector) ? this : this.parent.closest(selector); }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  emit(type) { this.listeners[type]({ preventDefault() {} }); }
}

// Runs the real dashboard code. Every text is its own key; `answers` are the replies of the API, in order.
function openDashboard(...answers) {
  const requests = [];
  const questions = [];
  const page = vm.createContext({
    API: 'https://api.test', BTN: 'btn', FIELD: {}, onLang: null, root: null,
    workspaceState: { view: 'settings', data: {} },
    window: { confirm(question) { questions.push(question); return true; } },
    document: { getElementById: id => page.root.querySelector(`#${id}`) },
    t: key => key,
    fieldCopy: key => key,
    guildIconUrl: () => null,
    guildInitials: () => 'QA',
    botProfileImageUrl: (saved, guild, key) => saved[key],
    authHeaders: () => ({}),
    view(html) { page.root = new Element(parse5.parseFragment(html)); },
    async fetchWithTimeout(url, { method = 'GET', body } = {}) {
      requests.push({ method, path: new URL(url).pathname, body: body && JSON.parse(body) });
      const [status, json] = await answers.shift();
      return { status, ok: status < 300, json: async () => json };
    },
  });
  vm.runInContext(code, page);
  return { page, requests, questions };
}

const guild = { id: '999', name: 'Settings QA' };

function openChannelOverride(stored, ...answers) {
  const { page, requests } = openDashboard(...answers);
  const meta = {
    capabilities: { channelProfiles: true },
    options: { channels: [{ id: '123', label: '#tts' }] },
    channelProfiles: stored ? [{ channelId: '123', ...stored }] : [],
  };
  page.view(page.profileEditorHtml(meta));
  const hasEdits = page.wireProfileEditor(guild, [guild], meta, () => {});
  const channel = page.root.querySelector('#dashProfileChannel');
  channel.value = '123';
  channel.emit('change');
  return {
    hasEdits, requests, workspace: page.workspaceState,
    field: name => page.root.querySelector(`[data-p="${name}"]`),
    status: page.root.querySelector('#dashProfileStatus'),
    async save() {
      page.root.querySelector('#dashProfileSave').emit('click');
      await settle();
    },
    async remove() {
      page.root.querySelector('#dashProfileDelete').emit('click');
      await settle();
    },
  };
}

test('Google HD cannot be chosen for a channel, and a channel that has it shows the default engine', async () => {
  const saved = { capabilities: { channelProfiles: true }, options: {}, channelProfiles: [{ channelId: '123', engine: 'google' }] };
  const override = openChannelOverride({ engine: 'gcloud', maxChars: 200 }, [200, saved]);
  const engine = override.field('engine');
  assert.deepEqual(engine.options, ['', 'google', 'piper', 'kokoro']);
  assert.equal(engine.value, 'google');
  assert.equal(override.hasEdits(), false);
  override.field('maxChars').value = '300';
  await override.save();
  assert.equal(override.requests[0].path, '/api/dashboard/guild/999/profile/123');
  assert.equal(override.requests[0].body.engine, 'google');
  assert.equal(override.requests[0].body.maxChars, 300);
  assert.equal(override.status.textContent, 'dashboard.saved');
});

// Production has no translation provider. A value saved earlier stays: the API keeps a field that is not sent.
test('the dashboard does not offer automatic translation and leaves a saved value alone', async () => {
  const saved = { capabilities: { channelProfiles: true }, options: {}, channelProfiles: [{ channelId: '123', translationEnabled: true, maxChars: 300 }] };
  const override = openChannelOverride({ translationEnabled: true, maxChars: 200 }, [200, saved]);
  assert.equal(override.field('translationEnabled'), null);
  assert.equal(override.hasEdits(), false);
  override.field('maxChars').value = '300';
  await override.save();
  assert.equal('translationEnabled' in override.requests[0].body, false);
  assert.equal(override.requests[0].body.maxChars, 300);
  assert.doesNotMatch(source, /translationEnabled/);
  assert.doesNotMatch(fs.readFileSync('site/js/i18n-v42.js', 'utf8'), /dashboard\.[fd]_translationEnabled/);
});

test('the engine of a channel stays as it was saved', () => {
  for (const engine of ['google', 'piper', 'kokoro']) {
    assert.equal(openChannelOverride({ engine }).field('engine').value, engine);
  }
  assert.equal(openChannelOverride({ engine: null }).field('engine').value, '');
  assert.equal(openChannelOverride(null).field('engine').value, '');
});

test('a paid option refused for a channel without server Premium says so and keeps the edits', async () => {
  const override = openChannelOverride(null,
    [403, { error: 'premium_required' }], [403, { error: 'forbidden' }], [400, { error: 'invalid_profile', field: 'limit' }]);
  override.field('engine').value = 'kokoro';
  for (const reason of ['dashboard.profilePremium', 'dashboard.saveFail', 'dashboard.profileLimit']) {
    await override.save();
    assert.equal(override.status.textContent, reason);
    assert.equal(override.field('engine').value, 'kokoro');
    assert.equal(override.hasEdits(), true);
  }
});

test('the answer for an override is ignored after another server was opened', async () => {
  const saved = { capabilities: { channelProfiles: true }, options: {}, channelProfiles: [] };
  for (const [action, ...before] of [['save'], ['remove', [204]]]) {
    let answer;
    const override = openChannelOverride({ speed: 1.5 }, ...before, new Promise(resolve => { answer = resolve; }));
    await override[action]();
    // Opening another server starts a new request and forgets the data of the previous one.
    Object.assign(override.workspace, { requestSeq: 1, data: null });
    answer([200, saved]);
    await settle();
    assert.equal(override.workspace.data, null, action);
    assert.equal(override.status.textContent, 'dashboard.saving', action);
  }
});

test('a saved role that cannot be chosen here stays selected and has its own label', () => {
  const { page } = openDashboard();
  page.t = key => key.startsWith('dashboard.unavailable') ? `{name} ${key}` : key;
  const booster = { id: '7', label: '7', unavailable: true };
  const meta = { options: { roles: [booster, { id: '1', label: 'Helpers' }], channels: [booster], voices: [booster] } };
  const list = (key, value) => {
    page.view(page.selHtml(key, value, meta));
    return page.root.querySelector('select');
  };
  for (const key of ['priorityRoleId', 'blockedRoleId']) {
    const select = list(key, '7');
    assert.deepEqual(select.options, ['', '7', '1'], key);
    assert.equal(select.value, '7', key);
    const option = select.querySelector('[value="7"]');
    assert.equal(option.textContent, '7 dashboard.unavailableRole', key);
    assert.equal(option.disabled, true, key);
  }
  assert.equal(list('priorityRoleId', null).value, '');
  assert.equal(list('ttsChannelId', '7').querySelector('[value="7"]').textContent, '7 dashboard.unavailableChannel');
  assert.equal(list('defaultVoice', '7').querySelector('[value="7"]').textContent, '7 dashboard.unavailableVoice');
});

async function openBotProfile(saved, ...answers) {
  const { page, requests, questions } = openDashboard([200, { defaultName: 'Vozen TTS', nick: null, avatar: null, banner: null, ...saved }], ...answers);
  page.renderBotProfile(guild);
  await settle();
  const reset = page.root.querySelector('[data-reset]');
  return {
    questions, reset,
    sent: () => requests.filter(({ method }) => method === 'POST').map(({ body }) => body),
    banner: page.root.querySelector('.tts-profile-banner').querySelector('img'),
    imageButtons: page.root.querySelectorAll('[data-image]'),
    async restore() {
      reset.emit('click');
      await settle();
    },
  };
}

test('a server whose Premium ended can still remove the bot avatar and banner', async () => {
  const cleared = { nick: null, avatar: null, banner: null, canEditImages: false };
  for (const images of [{ avatar: 'a1' }, { banner: 'b1' }, { nick: 'Old name', avatar: 'a1', banner: 'b1' }]) {
    const profile = await openBotProfile({ canEditImages: false, ...images }, [200, cleared]);
    assert.equal(profile.reset.disabled, false);
    assert.equal(profile.reset.textContent, 'dashboard.botProfileReset');
    assert.ok(profile.imageButtons.every(button => button.hidden && button.disabled));
    await profile.restore();
    assert.deepEqual(profile.questions, ['dashboard.botProfileConfirm']);
    assert.deepEqual(profile.sent(), [{ reset: true }]);
    assert.equal(profile.banner.hidden, true);
    assert.equal(profile.reset.disabled, true);
    assert.equal(profile.reset.textContent, 'dashboard.botProfileResetName');
  }
});

test('without images the reset of a server without Premium is only about the name', async () => {
  assert.equal((await openBotProfile({ canEditImages: false })).reset.disabled, true);
  const profile = await openBotProfile({ canEditImages: false, nick: 'Old name' }, [200, { nick: null }]);
  assert.equal(profile.reset.textContent, 'dashboard.botProfileResetName');
  await profile.restore();
  assert.deepEqual(profile.questions, ['dashboard.botProfileConfirmName']);
  assert.deepEqual(profile.sent(), [{ nick: '' }]);
});

test('a Premium server keeps the full reset', async () => {
  const profile = await openBotProfile({ canEditImages: true, nick: 'Old name' }, [200, { nick: null }]);
  assert.equal(profile.reset.textContent, 'dashboard.botProfileReset');
  assert.ok(profile.imageButtons.every(button => !button.hidden && !button.disabled));
  await profile.restore();
  assert.deepEqual(profile.questions, ['dashboard.botProfileConfirm']);
  assert.deepEqual(profile.sent(), [{ reset: true }]);
});
