import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from './api-errors';
import { setHelperLocale } from './i18n';
import { errorText, SettingsIssuesError, settingsIssuesText, type SettingsIssue } from './settings-error';

const translated = ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'];
const refused = (code: string, status = 400) => new ApiError(code, status, code);
const names = {
  field: (key: string) => key === 'xpMin' ? { label: 'Minimum XP', min: 1, max: 1000 }
    : key === 'logChannel' ? { label: 'Log channel' } : key === 'roleIds' ? { label: 'Panel roles' } : undefined,
  feature: (key: string) => key === 'management.moderation' ? 'Moderation' : undefined,
};
const issue = (path: string, code: string, message = code, severity = 'error'): SettingsIssue => ({ path, code, message, severity });

afterEach(() => { setHelperLocale('en'); });

describe('errorText', () => {
  it.each([
    ['guild_changed', 'This page was opened for another server. Reload it to continue.'],
    ['rss_provider_unavailable', 'Could not read this feed. Check the address and try again.'],
    ['rss_redirect_blocked', 'This address redirects to another one. Open it in your browser, then copy the final address and paste it here.'],
    ['rss_feed_too_large', 'This feed is too large for Helper to read. Choose a feed with shorter posts.'],
    ['rss_not_a_feed', 'This address does not open an RSS or Atom feed. Copy the address of the feed, not of the page.'],
    ['rss_feed_empty', 'This source has no posts yet. Check the address or choose another one.'],
    ['discord_channel_not_in_guild', 'Choose a channel that still exists in this server.'],
    ['premium_unavailable', 'Could not check the plan of this server. Try again in a moment.'],
    ['rate_limited', 'Too many requests. Wait a moment and try again.'],
    ['quarantine_role_missing', 'Nobody will be held during a raid yet. In “Join protection”, choose a Quarantine role below Helper’s highest role and set the action to Quarantine. Until then, Helper only sends alerts.'],
    ['custom_command_exists', 'This command already exists. Edit it instead.'],
    ['invalid_custom_command_name', 'Use 1 to 32 characters in the command name: letters from a to z, numbers, hyphens or underscores.'],
    ['invalid_emoji', 'Use one emoji, such as ⭐. For an emoji of your server, write \\ before it in Discord, send the message, and paste here the code that appears.'],
    ['workflow_quota_exceeded', 'You have reached the limit of your plan. Delete one or upgrade to add more.'],
    ['ticket_panel_quota_reached', 'You have reached the limit of your plan. Delete one or upgrade to add more.'],
  ])('explains %s in every language', (code, english) => {
    expect(errorText(refused(code))).toBe(english);
    expect(errorText(new Error(code))).toBe(english);
    expect(errorText(code)).toBe(english);
    for (const locale of translated) {
      setHelperLocale(locale);
      expect(errorText(refused(code)), locale).not.toBe(english);
      expect(errorText(refused(code)), locale).not.toContain(code);
    }
  });

  it('never shows an unknown code', () => {
    expect(errorText(refused('store_error', 500))).toBe('Something went wrong. Try again in a few minutes.');
    expect(errorText(refused('store_error', 500), 'Could not save the template.')).toBe('Could not save the template.');
    setHelperLocale('pt');
    expect(errorText(refused('store_error', 500))).toBe('Algo correu mal. Tenta novamente daqui a alguns minutos.');
    expect(errorText('some_new_code')).toBe('Algo correu mal. Tenta novamente daqui a alguns minutos.');
  });

  it('tells the connection, the session and the request limit apart', () => {
    expect(errorText(new TypeError('Failed to fetch'), 'Could not save the template.')).toBe('Check your connection and try again.');
    expect(errorText(refused('unauthorized', 401))).toBe('Your session expired. Sign in again.');
    expect(errorText(new ApiError('API 429', 429))).toBe('Too many requests. Wait a moment and try again.');
  });
});

describe('settingsIssuesText', () => {
  it('names the field and its range instead of repeating the API text', () => {
    const problem = issue('xpMin', 'out_of_range', 'O valor tem de estar entre 1 e 1000.');
    expect(settingsIssuesText([problem], names)).toBe('Minimum XP: Choose a value between 1 and 1000.');
    expect(settingsIssuesText([{ ...problem, message: 'Value must be between 1 and 1000.' }], names))
      .toBe('Minimum XP: Choose a value between 1 and 1000.');
    setHelperLocale('fr');
    expect(settingsIssuesText([problem], names)).toBe('Minimum XP: Choisissez une valeur entre 1 et 1000.');
  });

  it('says a problem reported twice only once', () => {
    expect(settingsIssuesText([
      issue('xpMin', 'xp_range_reversed', 'O XP máximo tem de ser igual ou superior ao mínimo.'),
      issue('xpMin', 'must_be_at_least_minimum', 'Maximum XP must be at least minimum XP.'),
    ], names)).toBe('Minimum XP: Maximum XP cannot be lower than minimum XP.');
  });

  it('names the permission, the channel field and the missing feature', () => {
    expect(settingsIssuesText([issue('permissions.manage_roles', 'missing_permission')], names))
      .toBe('Your Discord account needs this permission: Manage roles.');
    expect(settingsIssuesText([issue('permissions.bot_manage_messages', 'missing_bot_permission')], names))
      .toBe('Helper needs this Discord permission: Manage messages.');
    expect(settingsIssuesText([issue('permissions.channel.logChannel.send_messages', 'missing_channel_permission')], names))
      .toBe('Log channel: Helper needs this Discord permission: Send messages.');
    expect(settingsIssuesText([issue('dependencies.features.management.moderation', 'feature_dependency_disabled')], names))
      .toBe('Turn on “Moderation” first. This feature depends on it.');
  });

  it('names the field of a problem inside a list', () => {
    expect(settingsIssuesText([issue('roleIds[0]', 'role_not_found'), issue('roleIds[12]', 'role_not_found')], names))
      .toBe('Panel roles: Choose a role that still exists in this server.');
    expect(settingsIssuesText([issue('permissions.channel.logChannel[1].send_messages', 'missing_channel_permission')], names))
      .toBe('Log channel: Helper needs this Discord permission: Send messages.');
  });

  it('keeps a code it does not know out of the text', () => {
    expect(settingsIssuesText([issue('logChannel', 'brand_new_rule', 'Regra nova.')], names))
      .toBe('Log channel: This value is not valid. Check it and try again.');
  });

  it('keeps only the errors of a refused configuration', () => {
    const error = new SettingsIssuesError([issue('xpMin', 'out_of_range'), issue('discord_context', 'discord_context_stale', '', 'warning')]);
    expect(error.issues.map(item => item.code)).toEqual(['out_of_range']);
    expect(errorText(error)).toBe('Some settings are not valid. Check them and try again.');
  });
});
