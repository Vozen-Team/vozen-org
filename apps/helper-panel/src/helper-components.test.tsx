// @vitest-environment jsdom
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GuildContext, StudioTemplate } from './api';

const translation = vi.hoisted(() => ({ locale: 'en', sources: [] as string[] }));
vi.mock('./api', async () => ({ api: {}, ApiError: (await import('./api-errors')).ApiError }));
vi.mock('./i18n', () => {
  const helperText = (source: string, variables?: Record<string, string | number>) => {
    translation.sources.push(source);
    const text = translation.locale === 'en' ? source : `⟦${translation.locale}:${source}⟧`;
    return text.replace(/\{(\w+)\}/g, (placeholder, key: string) => String(variables?.[key] ?? placeholder));
  };
  return {
    helperLocale: () => translation.locale,
    helperText,
    helperT: (_key: string, source: string, variables?: Record<string, string | number>) => helperText(source, variables),
  };
});

import { api, ApiError } from './api';
import { CustomCommandManager, FieldControl, TemplateManager } from './App';
import { AchievementSettings } from './achievement-settings';
import { BirthdayChannel } from './birthday-channel-setup';
import { featureDemo } from './feature-demo';
import { FeatureSimulation } from './feature-simulation';
import { LevelsSettings } from './levels-settings-panel';
import { PremiumBannerSwitch } from './premium-banner-switch';
import { ResourceMultiSelect } from './resource-multi-select';
import { StarboardChannel } from './starboard-channel-setup';
import { TicketPanelChannel } from './ticket-channel-setup';
import { WelcomeGuideSteps, welcomeSettingCopy, welcomeSettingsGroups } from './welcome-settings';
import gaps from './helper-components-source.json';
import componentCopy from './helper-components-copy.json';

const translations: Record<string, Partial<Record<string, string>>> = componentCopy;
const nonEnglishLocales = ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'];

afterEach(() => { translation.locale = 'en'; translation.sources = []; });

let root: Root | null = null;
async function mount(node: ReactNode): Promise<HTMLElement> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () => { root!.render(node); });
  return container;
}
afterEach(async () => {
  await act(async () => { root?.unmount(); });
  root = null;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('component source translation delegation', () => {
  for (const locale of ['en', 'pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    it(`keeps media assets and API values while selecting ${locale} text`, () => {
      translation.locale = locale;
      const demo = featureDemo('community.birthdays', locale)!;
      expect(demo.asset).toBe(`birthdays-${locale === 'pt' ? 'pt' : 'en'}`);
      expect(demo.steps.join(' ')).toContain('/birthday-set');
      expect(demo.steps.join(' ')).toContain('/birthday-remove');
      if (locale === 'pt') expect(demo.title).toContain('Aniversários');
      else if (locale !== 'en') expect(demo.title).toBe(translations['How Birthdays work · looping animation'][locale]);
      const groups = welcomeSettingsGroups(locale);
      expect(groups.flatMap(group => group.keys)).toContain('dmMessage');
      const original = { key: 'rulesChannel', label: 'Original', maxLength: 80 };
      expect(welcomeSettingCopy(original, locale)).toMatchObject({ key: 'rulesChannel', maxLength: 80 });
      expect(original.label).toBe('Original');
      if (!['en', 'pt'].includes(locale)) expect(groups[0].title).toContain(`⟦${locale}:`);
    });
  }

  it('translates admin, levels, resource and Premium copy without looking up user data', () => {
    translation.locale = 'fr';
    const name = 'Features custom role';
    const context = {
      guildId: '111', roles: [{ id: '222', name }], channels: [],
      capabilities: { roleSelectors: true }, bot: { available: false },
    } as unknown as GuildContext;
    const html = renderToStaticMarkup(<>
      <BirthdayChannel context={null} onCreated={() => {}} />
      <StarboardChannel context={null} onCreated={() => {}} />
      <TicketPanelChannel context={null} onCreated={() => {}} />
      <TicketPanelChannel context={null} category onCreated={() => {}} />
      <ResourceMultiSelect label="Custom channel" options={[{ id: '222', label: name }]} value={['333']} onChange={() => {}} />
      <LevelsSettings config={{ levelRoles: ['5=222'] }} keys={['levelRoles']} context={context} locale="fr"
        renderField={() => null} onChange={() => {}} customization={null} premium={false} />
      <WelcomeGuideSteps value={['future_custom_step']} locale="fr" onChange={() => {}} />
      <PremiumBannerSwitch guildId="111" guildName="Features server" onActivated={async () => {}} />
    </>);
    for (const source of ['Create a birthday channel', 'Dedicated Starboard channel', 'Create a ticket panel channel',
      'Create a private ticket category', 'Unavailable resource', 'Level rewards', 'Saved option', 'Activate Premium on this server?']) {
      expect(translation.sources).toContain(source);
    }
    expect(html).toContain(name);
    expect(html).toContain('future_custom_step');
    for (const value of [name, 'Features server', 'future_custom_step', '333']) expect(translation.sources).not.toContain(value);
  });

  it('passes the full site locale to the simulation transcript', () => {
    translation.locale = 'ko';
    const html = renderToStaticMarkup(<FeatureSimulation draft={{ guildId: '111', key: 'community.birthdays',
      label: 'Birthdays', config: {}, enabled: false, names: { field: () => undefined, feature: () => undefined } }} onClose={() => {}} />);
    expect(html).toContain('생일 작동 방식');
    expect(html).toContain('birthdays-en.gif');
    expect(html).toContain('⟦ko:Birthdays⟧');
    expect(translation.sources).toContain('Birthdays');
  });

  it('opens the clean collection route without a language query', () => {
    const html = renderToStaticMarkup(<AchievementSettings guildId="111" onTest={() => {}} />);
    expect(html).toContain('href="/panel/collection/?server=111"');
    expect(html).not.toContain('?lang=');
  });

  it('keeps untranslated sources unique and records fixed placeholders, never names', () => {
    expect(gaps.length).toBe(new Set(gaps).size);
    expect(gaps).toContain('#{channel} is ready and selected. Check automatic saving above. Enable Birthdays to send announcements.');
    expect(gaps).not.toContain('Features server');
    expect(gaps).not.toContain('birthdays-en');
  });

  it('provides every audited gap in all nine non-English locales with intact placeholders and commands', () => {
    for (const source of gaps) for (const locale of nonEnglishLocales) {
      const text = translations[source]?.[locale];
      expect(text, `${locale}: ${source}`).toBeTruthy();
      expect(text).not.toBe(source);
      expect(text).not.toContain('ZXQ');
      expect(text!.match(/\{\w+\}/g)?.sort() ?? []).toEqual(source.match(/\{\w+\}/g)?.sort() ?? []);
      for (const command of source.match(/\/[a-z][a-z_-]+(?: show: True)?/g) ?? []) expect(text).toContain(command);
      for (const name of ['Helper', 'Discord', 'Starboard', 'Creator Channel', 'Premium', '@everyone', '#starboard']) {
        if (source.includes(name)) expect(text).toContain(name);
      }
    }
  });

  it('translates all 14 demo transcripts independently of the selected media language', () => {
    const keys = ['management.invite_tracker', 'utility.temp_channels', 'community.economy', 'community.achievements',
      'community.leaderboard', 'community.levels', 'community.birthdays', 'community.events', 'management.polls',
      'community.starboard', 'community.suggestions', 'community.giveaways', 'support.tickets', 'support.welcome'];
    for (const key of keys) {
      const english = featureDemo(key, 'en')!;
      for (const locale of nonEnglishLocales) {
        const demo = featureDemo(key, locale)!;
        expect(demo.title).toBe(translations[english.title][locale]);
        expect(demo.example).toBe(translations[english.example][locale]);
        expect(demo.steps).toEqual(english.steps.map(step => translations[step][locale]));
        expect(demo.asset).toBe(english.asset.replace(/-en$/, locale === 'pt' ? '-pt' : '-en'));
      }
    }
  });
});

async function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('single resource settings', () => {
  const context: GuildContext = {
    guildId: '10', name: 'Sample',
    channels: [{ id: '20', name: 'alerts', type: 'text' }, { id: '29', name: 'Community', type: 'category' }],
    roles: [{ id: '31', name: 'Gaming', position: 1, manageable: true }],
    capabilities: { channelSelectors: true, roleSelectors: true },
  } as GuildContext;
  const shown = (container: HTMLElement) => Array.from(container.querySelector('select')!.selectedOptions, option => option.textContent);

  it.each([['channel', '20', '#alerts'], ['category', '29', '▾ Community'], ['role', '31', '@Gaming']] as const)(
    'shows a deleted %s as unavailable instead of an empty choice', async (kind, id, name) => {
      const onChange = vi.fn();
      const field = { key: 'target', label: 'Target', kind };
      const container = await mount(<FieldControl context={context} value="77" onChange={onChange} field={field} />);
      expect(shown(container)).toEqual(['Unavailable resource (77)']);
      const select = container.querySelector('select')!;
      select.value = '';
      await act(async () => { select.dispatchEvent(new Event('change', { bubbles: true })); });
      expect(onChange.mock.calls).toEqual([['target', '']]);

      for (const [value, text] of [[id, name], ['', 'Choose a resource']]) {
        const current = await mount(<FieldControl context={context} value={value} onChange={onChange} field={field} />);
        expect(shown(current)).toEqual([expect.stringContaining(text)]);
        expect(current.textContent).not.toContain('Unavailable resource');
      }
    });
});

describe('number settings', () => {
  it('keeps a cleared or out-of-range number in the box without saving it', async () => {
    const onChange = vi.fn();
    const container = await mount(<FieldControl context={null} value={15} onChange={onChange}
      field={{ key: 'xpMin', label: 'Minimum XP', kind: 'number', min: 1, max: 1000 }} />);
    const input = container.querySelector('input')!;
    await type(input, '');
    expect(input.value).toBe('');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(container.textContent).toContain('Choose a value between 1 and 1000.');
    await type(input, '2000');
    expect(onChange).not.toHaveBeenCalled();
    await type(input, '200');
    expect(onChange.mock.calls).toEqual([['xpMin', 200]]);
    expect(container.textContent).not.toContain('Choose a value between');
    await type(input, '');
    await act(async () => { input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    expect(input.value).toBe('15');
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('custom commands', () => {
  it('unlocks the form when the feature is turned on, and keeps the typed name when the limits change', async () => {
    const answer = (enabled: boolean, limit: number) => ({ commands: [], enabled, limit, maxResponseLength: 500 });
    api.customCommands = vi.fn().mockResolvedValueOnce(answer(false, 5)).mockResolvedValueOnce(answer(true, 5)).mockResolvedValueOnce(answer(true, 20)) as unknown as typeof api.customCommands;
    const container = await mount(<CustomCommandManager enabled={false} revision={0} localPreviewMode={false} />);
    const show = (enabled: boolean, revision: number) => act(async () => { root!.render(<CustomCommandManager enabled={enabled} revision={revision} localPreviewMode={false} />); });
    const name = container.querySelector('input')!;
    expect(name.disabled).toBe(true);
    expect(container.textContent).toContain('Turn this feature on to add commands.');
    await show(true, 1);
    expect(name.disabled).toBe(false);
    expect(container.querySelector('textarea')!.disabled).toBe(false);
    expect(container.textContent).not.toContain('Turn this feature on to add commands.');
    await type(name, 'rules');
    await show(true, 2);
    expect(name.value).toBe('rules');
    expect(container.textContent).toContain('0/20 commands used');
    expect(api.customCommands).toHaveBeenCalledTimes(3);
  });

  it.each([['the list on screen', true], ['another manager, after the list was loaded', false]])(
    'keeps the old answer of a command that already exists in %s', async (_place, listed) => {
      const old = { name: 'rules', content: 'Read #rules.' };
      const answer = (commands: unknown[]) => ({ commands, enabled: true, limit: 5, maxResponseLength: 500 });
      api.customCommands = vi.fn().mockResolvedValueOnce(answer(listed ? [old] : [])).mockResolvedValue(answer([old])) as unknown as typeof api.customCommands;
      const create = api.createCustomCommand = vi.fn().mockRejectedValue(new ApiError('custom_command_exists', 409, 'custom_command_exists'));
      const container = await mount(<CustomCommandManager enabled revision={0} localPreviewMode={false} />);
      await type(container.querySelector('input')!, ' Rules');
      await type(container.querySelector('textarea')!, 'New answer');
      await act(async () => { container.querySelector<HTMLButtonElement>('button.secondary')!.click(); });
      expect(container.querySelector('[role="alert"]')!.textContent).toBe('This command already exists. Edit it instead.');
      expect(create).toHaveBeenCalledTimes(listed ? 0 : 1);
      expect(Array.from(container.querySelectorAll('.template-row > div:first-child'), row => row.textContent)).toEqual(['rulesRead #rules.']);
      expect(container.querySelector('textarea')!.value).toBe('New answer');
    });

  it('still saves a changed answer of a command that is being edited', async () => {
    const old = { name: 'rules', content: 'Read #rules.' };
    api.customCommands = vi.fn().mockResolvedValue({ commands: [old], enabled: true, limit: 5, maxResponseLength: 500 });
    api.updateCustomCommand = vi.fn().mockResolvedValue({ guildId: '10', command: { ...old, content: 'New answer' } });
    const container = await mount(<CustomCommandManager enabled revision={0} localPreviewMode={false} />);
    await act(async () => { container.querySelector<HTMLButtonElement>('.template-row button')!.click(); });
    await type(container.querySelector('textarea')!, 'New answer');
    await act(async () => { container.querySelector<HTMLButtonElement>('button.secondary')!.click(); });
    expect(vi.mocked(api.updateCustomCommand).mock.calls).toEqual([['rules', 'New answer']]);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector('.template-row')!.textContent).toContain('New answer');
  });
});

describe('template manager', () => {
  const template = (id: string, name: string): StudioTemplate => ({
    id, name, description: '', modules: [], config: {}, version: 1, created_at: '', updated_at: '',
  });

  it('saves a message and offers no choice of modules', async () => {
    const saved = template('3', 'Welcome kit');
    api.createStudioTemplate = vi.fn().mockResolvedValue({ guildId: '10', template: saved });
    const onChange = vi.fn();
    const container = await mount(<TemplateManager templates={[]} onChange={onChange} localPreviewMode={false} />);
    expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect(container.querySelector('h3')!.textContent).toBe('Save a message template');
    expect(container.textContent).not.toMatch(/module|export|server setup/i);
    await type(container.querySelector('input')!, 'Welcome kit');
    await type(container.querySelector('textarea')!, 'Welcome to {server}, {member}!');
    await act(async () => { container.querySelector<HTMLButtonElement>('button.secondary')!.click(); });
    expect(vi.mocked(api.createStudioTemplate).mock.calls).toEqual([[
      { name: 'Welcome kit', description: '', modules: [], config: { content: 'Welcome to {server}, {member}!' } }]]);
    expect(onChange.mock.calls).toEqual([[[saved]]]);
  });

  it('removes a deleted template when the API answers without a body', async () => {
    const { api: real } = await vi.importActual<typeof import('./api')>('./api');
    api.deleteStudioTemplate = real.deleteStudioTemplate;
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    function Harness() {
      const [templates, setTemplates] = useState([template('1', 'Community'), template('2', 'Gaming')]);
      return <TemplateManager templates={templates} onChange={setTemplates} localPreviewMode={false} />;
    }
    const container = await mount(<Harness />);
    const rows = () => Array.from(container.querySelectorAll('.template-row b'), item => item.textContent);
    expect(rows()).toEqual(['Community', 'Gaming']);
    await act(async () => { container.querySelector<HTMLButtonElement>('.template-row button')!.click(); });
    expect(fetch.mock.calls[0][1].method).toBe('DELETE');
    expect(rows()).toEqual(['Gaming']);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('explains a refused deletion instead of showing the code of the API', async () => {
    api.deleteStudioTemplate = vi.fn().mockRejectedValueOnce(new ApiError('template_not_found', 404, 'template_not_found'))
      .mockRejectedValueOnce(new ApiError('store_error', 500, 'store_error'));
    const container = await mount(<TemplateManager templates={[template('1', 'Community')]} onChange={() => {}} localPreviewMode={false} />);
    const alert = async () => {
      await act(async () => { container.querySelector<HTMLButtonElement>('.template-row button')!.click(); });
      return container.querySelector('[role="alert"]')?.textContent;
    };
    expect(await alert()).toBe('This item no longer exists. Reload the page.');
    expect(await alert()).toBe('Could not delete the template.');
  });
});
