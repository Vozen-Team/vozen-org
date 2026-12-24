import { ApiError } from './api-errors';
import { helperText } from './i18n';

export type SettingsIssue = { path: string; code: string; message: string; severity: string };
export type SettingsNames = {
  field: (key: string) => { label: string; min?: number; max?: number } | undefined;
  feature: (key: string) => string | undefined;
};

// Carries the issues so the text is built in the language on screen, not when the check failed.
export class SettingsIssuesError extends Error {
  readonly issues: SettingsIssue[];
  constructor(issues: SettingsIssue[]) {
    super('feature_preflight_failed');
    this.name = 'SettingsIssuesError';
    this.issues = issues.filter(issue => issue.severity === 'error');
  }
}

// First match wins, so the exact names come before the general endings.
const TEXTS: Array<[RegExp, () => string]> = [
  [/^guild_(changed|switch_mismatch)$/, () => helperText('This page was opened for another server. Reload it to continue.')],
  [/revision_conflict$/, () => helperText('The configuration changed in another session. Reload before editing again; your draft is still here.')],
  [/^premium_required$/, () => helperText('Unlock Vozen Premium for this server to configure it.')],
  [/^premium_unavailable$/, () => helperText('Could not check the plan of this server. Try again in a moment.')],
  [/^guild_not_managed$/, () => helperText('You no longer have permission to manage this server.')],
  [/^feature_disabled$/, () => helperText('Turn this feature on first.')],
  [/_(limit_reached|quota_exceeded|quota_reached)$/, () => helperText('You have reached the limit of your plan. Delete one or upgrade to add more.')],
  [/(^|_)rate_limited$/, () => helperText('Too many requests. Wait a moment and try again.')],
  [/^(rss_feed_empty|youtube_no_public_video)$/, () => helperText('This source has no posts yet. Check the address or choose another one.')],
  [/^rss_redirect_blocked$/, () => helperText('This address redirects to another one. Open it in your browser, then copy the final address and paste it here.')],
  [/^rss_feed_too_large$/, () => helperText('This feed is too large for Helper to read. Choose a feed with shorter posts.')],
  [/^rss_not_a_feed$/, () => helperText('This address does not open an RSS or Atom feed. Copy the address of the feed, not of the page.')],
  [/^(rss_provider_unavailable|rss_feed_not_found|rss_private_host|invalid_rss_url)$/, () => helperText('Could not read this feed. Check the address and try again.')],
  [/^(bluesky_profile|twitch_channel|youtube_channel)_not_found$|^invalid_(twitch_login|youtube_channel_id)$/, () => helperText('Account or channel not found. Check the name or ID.')],
  [/_subscription_exists$/, () => helperText('This server already has an alert for this source.')],
  [/^tiktok_(authorization_required|reconnect_required|refresh_failed)$/, () => helperText('Connect the TikTok account again.')],
  [/_(provider|eventsub)_unavailable$/, () => helperText('The external service is not responding. Try again in a few minutes.')],
  [/_not_configured$|_app_approval_required$|^(provider_not_ready|missing_provider_credential|official_integration_required|adapter_unavailable|feature_not_(available|operational|released))$/, () => helperText('This is not available yet.')],
  [/^(channel_not_found|channel_id_required|invalid_(discord_)?channel_id|discord_channel_not_in_guild|panel_channel_(wrong_guild|must_be_text)|invalid_panel_channel|role_panel_channel_required)$/, () => helperText('Choose a channel that still exists in this server.')],
  [/^(role_not_found|invalid_role_id|role_id_invalid|staff_role_missing)$/, () => helperText('Choose a role that still exists in this server.')],
  [/^role_not_(offerable|manageable)$/, () => helperText('Choose a role below your highest role and below Helper’s highest role.')],
  [/^quarantine_role_missing$/, () => helperText('Nobody will be held during a raid yet. In “Join protection”, choose a Quarantine role below Helper’s highest role and set the action to Quarantine. Until then, Helper only sends alerts.')],
  [/^everyone_not_allowed$/, () => helperText('Choose a role other than @everyone.')],
  [/^(role_panel_roles_required|invalid_role_ids)$/, () => helperText('Choose between one and five roles.')],
  [/_not_found$/, () => helperText('This item no longer exists. Reload the page.')],
  [/^quick_setup_manage_channels_required$/, () => helperText('You need the Manage Channels permission to create a channel here. Choose an existing channel instead.')],
  [/^missing_(bot_|channel_)?permission$|^discord_.*_failed$/, () => helperText('Discord refused this action. Check the channel and Helper’s permissions.')],
  [/^discord_|^invalid_discord_response$/, () => helperText('Discord is not responding. Try again in a moment.')],
  [/^custom_command_exists$/, () => helperText('This command already exists. Edit it instead.')],
  [/^(invalid_custom_command_name|custom_command_name_mismatch)$/, () => helperText('Use 1 to 32 characters in the command name: letters from a to z, numbers, hyphens or underscores.')],
  [/^(invalid_(custom_command_content|text|message|name|nickname|product_name)|role_panel_(title|description)_invalid|text_too_long|too_long|too_large)$/, () => helperText('This text is empty or too long.')],
  [/^(integer_required|invalid_uint)$/, () => helperText('Enter a whole number.')],
  [/^(xp_range_reversed|must_be_at_least_minimum)$/, () => helperText('Maximum XP cannot be lower than minimum XP.')],
  [/^(required|string_required|quarantine_role_required)$/, () => helperText('Fill in this field.')],
  [/^invalid_emoji$/, () => helperText('Use one emoji, such as ⭐. For an emoji of your server, write \\ before it in Discord, send the message, and paste here the code that appears.')],
  [/^invalid_url$/, () => helperText('Enter a full address that starts with http:// or https://.')],
  [/^join_gate_roles_must_differ$/, () => helperText('The verified role and the quarantine role must be different.')],
];

const knownText = (code: string): string | undefined => TEXTS.find(([pattern]) => pattern.test(code))?.[1]();
const tryLater = () => helperText('Something went wrong. Try again in a few minutes.');

/** Text for a failed request or a stored error code. `fallback` is already translated. */
export function errorText(cause: unknown, fallback = tryLater()): string {
  if (cause instanceof TypeError) return helperText('Check your connection and try again.');
  const code = typeof cause === 'string' ? cause : cause instanceof ApiError && cause.code || (cause instanceof Error ? cause.message : '');
  const known = knownText(code);
  if (known) return known;
  if (cause instanceof ApiError && cause.status === 401) return helperText('Your session expired. Sign in again.');
  if (cause instanceof ApiError && cause.status === 429) return helperText('Too many requests. Wait a moment and try again.');
  return /^(invalid_|feature_preflight_failed$)/.test(code) ? helperText('Some settings are not valid. Check them and try again.') : fallback;
}

// The permission is the last part of the path: permissions.bot.manage_roles, permissions.bot_manage_messages.
function permissionName(path: string): string | undefined {
  const key = (path.split('.').at(-1) ?? '').replace(/^bot_/, '').replace('messages_channel', 'messages');
  const name = helperText(key);
  return name === key ? undefined : name;
}

function issueText(issue: SettingsIssue, names: SettingsNames): string {
  // A problem inside a list has its position in the path: roleIds[0].
  const parts = issue.path.replace(/\[\d+\]/g, '').split('.');
  const field = names.field(parts[0]) ?? (issue.path.startsWith('permissions.channel.') ? names.field(parts[2]) : undefined);
  const permission = parts[0] === 'permissions' ? permissionName(issue.path) : undefined;
  const feature = issue.code === 'feature_dependency_disabled' ? names.feature(parts.slice(2).join('.')) : undefined;
  const text = feature ? helperText('Turn on “{feature}” first. This feature depends on it.', { feature })
    : permission && issue.code === 'missing_permission' ? helperText('Your Discord account needs this permission: {permission}.', { permission })
    : permission && /^missing_/.test(issue.code) ? helperText('Helper needs this Discord permission: {permission}.', { permission })
    : issue.code === 'out_of_range' && field?.min !== undefined && field.max !== undefined
      ? helperText('Choose a value between {min} and {max}.', { min: field.min, max: field.max })
    : knownText(issue.code) ?? helperText('This value is not valid. Check it and try again.');
  return field ? `${field.label}: ${text}` : text;
}

/** One sentence per problem; the same problem reported twice is shown once. */
export function settingsIssuesText(issues: SettingsIssue[], names: SettingsNames): string {
  return [...new Set(issues.map(issue => issueText(issue, names)))].join(' ') || tryLater();
}
