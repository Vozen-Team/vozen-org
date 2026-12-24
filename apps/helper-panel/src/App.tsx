import { navigatePanel, normalizePanelRoute, panelPath, panelRoute, PANEL_ROUTE_EVENT, rememberPanelReturn } from './panel-route';
import {EconomyShop} from './economy-shop';
import {AchievementSettings} from './achievement-settings';
import { overviewText } from './overview-i18n';
import { BotProfile, botProfileTitle } from './bot-profile';
import './overview.css';
import { ActivityFeed } from './activity-feed';
import { activityText } from './activity-i18n';
import { validActivityFeed } from './activity-model';
import { EcosystemTopbar, EcosystemAccountAvatar, useEcosystemAccount, discordAvatarUrl } from './ecosystem-topbar';
import { createElement, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { canonicalWelcomeKey, visibleWelcomeFeatures } from './welcome';
import { PremiumBannerSwitch } from './premium-banner-switch';
import type { PremiumSeatStatus } from './premium-activation';
import { FeatureSimulation, type SimulationDraft } from './feature-simulation';
import { StarboardChannel } from './starboard-channel-setup';
import { TicketPanelChannel } from './ticket-channel-setup';
import { TempCategoryCreate } from './temp-category-create';
import { BirthdayChannel } from './birthday-channel-setup';
import { ticketSettingsGroups, ticketSettingCopy } from './ticket-settings';
import { TicketsSettingsPanel } from './ticket-settings-panel';
import { FeatureSettingsPanel, hasFeatureLayout } from './feature-settings-panel';
import { featureFieldCopy } from './feature-layouts';
import { RolePanelSettings } from './role-panel-settings';
import rolePanelCopy from './role-panel-copy.json';
import './ticket-settings.css';
import { WelcomeSettingsPanel, welcomeSettingsGroups, welcomeSettingCopy, welcomeStepOptions, changeWelcomeStep } from './welcome-settings';
import './welcome-settings.css';
import { ProtectionSettings, ProtectionSettingsSkeleton, protectionRestorePrompt } from './antispam-settings';
import { LevelsSettings } from './levels-settings-panel';
import { levelSettingCopy } from './levels-settings';
import { addedGuild, guildStorage, preferredGuild, rememberGuild } from './last-guild';
import { clearInstallReturn, installReturnPending } from './install-return';
import {
  api,
  ApiError,
  NoHelperServersError,
  restoreOAuthReturnHash,
  setExpectedGuild,
  setGuildChangedText,
  type CustomCommand,
  type Feature,
  type FeatureConfig,
  type FeatureSchema,
  type ExternalProvider,
  type ExternalSubscription,
  type Guild,
  type GuildContext,
  type LeaderboardEntry,
  type Me,
  type QuickSetupState,
  type QuickSetupStepKey,
  type RankCardConfig,
  type ReminderRecord,
  type RolePanelRecord,
  type RssSubscription,
  type RssSubscriptionHealth,
  type StudioTemplate,
  type TwitchSubscription,
  type TwitchSubscriptionHealth,
  type WorkflowRecord,
  type YouTubeSubscription,
  type YouTubeSubscriptionHealth,
} from './api';
import { bundledFeatureSchema } from './feature-contract-fallback';
import { ticketStaffField, ticketStaffRoleOptions } from './ticket-staff';
import { createLoadGuard, isAbortError, type LoadGuard } from './load-lifecycle';
import { loadParts } from './server-data';
import { loadGuildResources } from './guild-resources';
import { readWorkspaceGuilds, requireWorkspaceGuild } from './workspace';
import { isRoleResourceOptionDisabled, roleResourceLabel, roleRequiresAssignment } from './role-resource';
import { ResourceMultiSelect } from './resource-multi-select';
import { createAutosave, type AutosaveState } from './autosave';
import { saveFailureKind, type SaveFailure } from './api-errors';
import { levelsPublishConfig, rankCardUnlocked } from './levels-publish';
import { PLAN_UNAVAILABLE, planUnknown } from './premium-plan';
import { NEW_ROLE_PANEL, rolePanelTarget } from './role-panel-target';
import { rssSubscriptionFor } from './rss-subscription';
import { UTC_OFFSETS } from './utc-offsets';
import { errorText, SettingsIssuesError, settingsIssuesText, type SettingsNames } from './settings-error';
import { publicationNeedsRepair, publicationText, rolePanelCanBeSentAgain } from './publication';
import { onlyAntiSpamSaved, protectionProfileConfigs, roleStepLocked, startingPointRoleNames, stepDefaultsStatus, withDraftPatches, type RoleStartingPoint } from './quick-setup';
import {
  helperLocale,
  helperText,
  useHelperLocale,
  helperT,
  LOCALE_OPTIONS,
  setHelperLocale,
  syncHelperDocumentLocale,
} from './i18n';

type HelperMessage = string | (() => string);
function localizedMessage(message: HelperMessage): string {
  return helperText(typeof message === 'function' ? message() : message);
}

const defaultRankCard: RankCardConfig = {
  font: 'system',
  primary_color: '#8EE5D2',
  text_color: '#F4F7FB',
  background_color: '#101725',
  overlay_opacity: 0.36,
  background_preset: null,
  background_url: null,
  background_data: null,
  avatar_ring_color: '#8EE5D2',
  avatar_ring_width: 4,
};
const swatches = ['#8EE5D2', '#7F9CF5', '#F6AD55', '#F687B3', '#A78BFA', '#F4F7FB'];
const presetOptions = [
  ['aurora-lake', 'Aurora Lake', '/panel/helper-tracker/rank-card-banners/banner-01-aurora-lake.webp', '/panel/helper-tracker/rank-card-banners/banner-01-aurora-lake.png'],
  ['neon-rain', 'Neon Rain', '/panel/helper-tracker/rank-card-banners/banner-02-neon-rain.webp', '/panel/helper-tracker/rank-card-banners/banner-02-neon-rain.png'],
  ['enchanted-forest', 'Enchanted Forest', '/panel/helper-tracker/rank-card-banners/banner-03-enchanted-forest.webp', '/panel/helper-tracker/rank-card-banners/banner-03-enchanted-forest.png'],
  ['desert-ruins', 'Desert Ruins', '/panel/helper-tracker/rank-card-banners/banner-04-desert-ruins.webp', '/panel/helper-tracker/rank-card-banners/banner-04-desert-ruins.png'],
  ['coral-cavern', 'Coral Cavern', '/panel/helper-tracker/rank-card-banners/banner-05-coral-cavern.webp', '/panel/helper-tracker/rank-card-banners/banner-05-coral-cavern.png'],
  ['sky-islands', 'Sky Islands', '/panel/helper-tracker/rank-card-banners/banner-06-sky-islands.webp', '/panel/helper-tracker/rank-card-banners/banner-06-sky-islands.png'],
  ['volcanic-forge', 'Volcanic Forge', '/panel/helper-tracker/rank-card-banners/banner-07-volcanic-forge.webp', '/panel/helper-tracker/rank-card-banners/banner-07-volcanic-forge.png'],
  ['moonlit-village', 'Moonlit Village', '/panel/helper-tracker/rank-card-banners/banner-08-moonlit-village.webp', '/panel/helper-tracker/rank-card-banners/banner-08-moonlit-village.png'],
  ['starship-hangar', 'Starship Hangar', '/panel/helper-tracker/rank-card-banners/banner-09-starship-hangar.webp', '/panel/helper-tracker/rank-card-banners/banner-09-starship-hangar.png'],
  ['lavender-storm', 'Lavender Storm', '/panel/helper-tracker/rank-card-banners/banner-10-lavender-storm.webp', '/panel/helper-tracker/rank-card-banners/banner-10-lavender-storm.png'],
  ['crystal-cavern', 'Crystal Cavern', '/panel/helper-tracker/rank-card-banners/banner-11-crystal-cavern.webp', '/panel/helper-tracker/rank-card-banners/banner-11-crystal-cavern.png'],
  ['sakura-shrine', 'Sakura Shrine', '/panel/helper-tracker/rank-card-banners/banner-12-sakura-shrine.webp', '/panel/helper-tracker/rank-card-banners/banner-12-sakura-shrine.png'],
  ['cosmic-nebula', 'Cosmic Nebula', '/panel/helper-tracker/rank-card-banners/banner-13-cosmic-nebula.webp', '/panel/helper-tracker/rank-card-banners/banner-13-cosmic-nebula.png'],
  ['frost-citadel', 'Frost Citadel', '/panel/helper-tracker/rank-card-banners/banner-14-frost-citadel.webp', '/panel/helper-tracker/rank-card-banners/banner-14-frost-citadel.png'],
  ['tropical-lagoon', 'Tropical Lagoon', '/panel/helper-tracker/rank-card-banners/banner-15-tropical-lagoon.webp', '/panel/helper-tracker/rank-card-banners/banner-15-tropical-lagoon.png'],
  ['clockwork-library', 'Clockwork Library', '/panel/helper-tracker/rank-card-banners/banner-16-clockwork-library.webp', '/panel/helper-tracker/rank-card-banners/banner-16-clockwork-library.png'],
] as const;
// Production builds must talk to the Rust API even when GitHub Pages does not
// inject Vite environment variables. Local preview is opt-in so a missing build
// variable cannot silently hide the real catalogue and guild state.
const localPreviewMode =
  (import.meta.env.VITE_HELPER_LOCAL_PREVIEW as string | undefined)?.toLowerCase() === 'true';

type Category =
  'all' | 'protection' | 'community' | 'management' | 'utility' | 'social' | 'growth' | 'web3';
type Route = {
  page: 'overview' | 'servers' | 'features' | 'activity' | 'bot-profile' | 'rank-card' | 'quick-setup' | 'detail';
  key?: string;
};
type ProviderSubscriptionHealth =
  | RssSubscriptionHealth
  | TwitchSubscriptionHealth
  | YouTubeSubscriptionHealth;
type FieldSpec = {
  key: string;
  label: string;
  kind:
    | 'toggle'
    | 'text'
    | 'number'
    | 'select'
    | 'textarea'
    | 'tags'
    | 'channel'
    | 'category'
    | 'channels'
    | 'role'
    | 'roles';
  help?: string;
  emptyLabel?: string;
  options?: Array<[string, string] | string>;
  min?: number;
  max?: number;
  maxLength?: number;
  step?: number;
  advanced?: boolean;
};
type SectionSpec = { title: string; description: string; fields: FieldSpec[] };

// The API adapter owns the schema.  Persisted settings can outlive a schema
// revision, so remove fields that no longer have a runtime projection before
// they reach the editor or a subsequent publish.  Provider adapters with an
// intentionally empty schema keep their dedicated subscription payload intact.
function configForSchema(
  schema: FeatureSchema,
  defaults: FeatureConfig,
  stored: FeatureConfig,
): FeatureConfig {
  const fields = schema.sections.flatMap((section) => section.fields);
  if (fields.length === 0) return { ...defaults, ...stored };
  const supported = new Set(fields.map((field) => field.key));
  return Object.fromEntries(
    Object.entries({ ...defaults, ...stored }).filter(([key]) => supported.has(key)),
  );
}

// The API still answers 10 for this setting. Saving the page would store it as the server's own
// limit and hold a Premium server under the automations of its plan.
const PREMIUM_WORKFLOWS = 25;
function featureDefaults(key: string, answered: FeatureConfig | undefined): FeatureConfig | undefined {
  if (key !== 'management.workflows' || typeof answered?.maxWorkflows !== 'number') return answered;
  return { ...answered, maxWorkflows: Math.max(answered.maxWorkflows, PREMIUM_WORKFLOWS) };
}

const pages = [
  { id: 'overview', label: 'Dashboard', icon: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z' },
  { id: 'quick-setup', label: 'Quick Setup', icon: 'M3 7h6m4 0h8M9 4v6M3 17h12m4 0h2m-6-3v6' },
  { id: 'features', label: 'Features', icon: 'M12 2v4m0 12v4M2 12h4m12 0h4M12 6a6 6 0 0 0 6 6 6 6 0 0 0-6 6 6 6 0 0 0-6-6 6 6 0 0 0 6-6Z' },
  { id: 'activity', label: 'Activity', icon: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z' },
  { id: 'bot-profile', label: 'Bot Profile', icon: 'M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5 20v-1a7 5 0 0 1 14 0v1' },
] as const;
const helperPageCopy: Record<string, [string, string]> = {
  overview: ['dashboard.overview', 'Overview'],
  'quick-setup': ['dashboard.quickSetup', 'Quick Setup'],
  features: ['nav.features', 'Features'],
  activity: ['helper.activity', 'Activity'],
  'rank-card': ['helper.xpIdentity', 'XP card'],
};
function helperPageLabel(id: string, fallback: string): string {
  if (id === 'bot-profile') return botProfileTitle();
  return helperText(helperPageCopy[id]?.[1] ?? fallback);
}
// Discord only accepts OAuth callback URLs registered on the Helper
// application. The API owns that callback, validates the installation and
// then returns the user to this panel with a fresh server-scoped session.
const HELPER_INVITE_HREF = 'https://api.vozen.org/rust/api/install/start';
const categories: { id: Category; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'protection', label: 'Protection' },
  { id: 'community', label: 'Community' },
  { id: 'management', label: 'Management' },
  { id: 'utility', label: 'Utilities' },
  { id: 'social', label: 'Social alerts' },
  { id: 'growth', label: 'Growth' },
  { id: 'web3', label: 'Web3' },
];
const demoGuilds: Guild[] = [{ id: 'demo', name: 'Demo server', canManage: true }];
const demoFeatures: Feature[] = [
  {
    key: 'protection.antispam',
    label: 'Spam protection',
    description: 'Detects flooding, repeated messages, and excessive mentions or links.',
    category: 'protection',
    capability: 'security',
    available: true,
    enabled: true,
  },
  {
    key: 'protection.antiscam',
    label: 'Scam protection',
    description: 'Blocks suspicious links, invites, and phishing patterns.',
    category: 'protection',
    capability: 'security',
    available: true,
    enabled: true,
  },
  {
    key: 'protection.anti_raid',
    label: 'Anti-raid',
    description: 'Responds to unusual joins and protects the server.',
    category: 'protection',
    capability: 'security',
    available: true,
    enabled: false,
  },
  {
    key: 'protection.join_gate',
    label: 'Join protection',
    description: 'Applies basic checks to new members.',
    category: 'protection',
    capability: 'security',
    available: true,
    enabled: false,
  },
  {
    key: 'community.levels',
    label: 'Levels & XP',
    description: 'Rewards healthy conversation with XP and levels.',
    category: 'community',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'community.leaderboard',
    label: 'XP leaderboard',
    description: 'Shows community progress with configurable privacy.',
    category: 'community',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'community.starboard',
    label: 'Starboard',
    description: 'Highlights popular community messages.',
    category: 'community',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'community.suggestions',
    label: 'Suggestions',
    description: 'Collects ideas and lets the community vote.',
    category: 'community',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'community.giveaways',
    label: 'Giveaways',
    description: 'Creates giveaways with trackable entries.',
    category: 'community',
    capability: 'events',
    available: true,
    enabled: false,
  },
  {
    key: 'support.tickets',
    label: 'Tickets',
    description: 'Keeps support requests in one place.',
    category: 'management',
    capability: 'support',
    available: true,
    enabled: false,
  },
  {
    key: 'support.welcome',
    label: 'Welcome',
    description: 'Welcome messages, optional orientation buttons, direct messages and automatic roles.',
    category: 'management',
    capability: 'core',
    available: true,
    enabled: false,
  },
  {
    key: 'management.nickname',
    label: 'Nickname',
    description: 'Sets the name the Helper displays in this server.',
    category: 'management',
    capability: 'core',
    available: true,
    enabled: false,
    maturity: 'operational',
    configurable: true,
  },
  {
    key: 'management.workflows',
    label: 'Automations',
    description: 'Connects a trigger to a response without code.',
    category: 'management',
    capability: 'automate',
    available: true,
    enabled: false,
  },
  {
    key: 'management.polls',
    label: 'Polls',
    description: 'Publishes simple polls for quick decisions.',
    category: 'management',
    capability: 'events',
    available: true,
    enabled: false,
  },
  {
    key: 'insights.stats',
    label: 'Stats channels',
    description: 'Tracks server activity and trends.',
    category: 'management',
    capability: 'insights',
    available: true,
    enabled: false,
  },
  {
    key: 'studio.rank_card',
    label: 'XP card',
    description: 'Personalizes the level card shown in Discord.',
    category: 'community',
    capability: 'studio',
    available: true,
    enabled: true,
  },
];
const additionalFeatures: Feature[] = [
  {
    key: 'management.moderation',
    label: 'Moderation',
    description: 'Centralizes server rules, alerts, and moderation actions.',
    category: 'management',
    capability: 'security',
    available: true,
    enabled: false,
  },
  {
    key: 'management.custom_commands',
    label: 'Custom commands',
    description: 'Creates reusable answers for community questions and routines.',
    category: 'management',
    capability: 'automate',
    available: true,
    enabled: false,
  },
  {
    key: 'management.audit',
    label: 'Audit & permissions',
    description: 'Tracks important changes and keeps your team aligned.',
    category: 'management',
    capability: 'security',
    available: true,
    enabled: false,
  },
  {
    key: 'management.privacy',
    label: 'Privacy & data',
    description: 'Control how members view and erase their own data.',
    category: 'management',
    capability: 'core',
    available: true,
    enabled: false,
  },
  {
    key: 'management.templates',
    label: 'Message templates',
    description: 'Save messages and reuse them in Welcome on this server.',
    category: 'management',
    capability: 'core',
    available: true,
    enabled: false,
  },
  {
    key: 'community.role_panels',
    label: 'Role panels',
    description: 'Let members choose roles through simple panels.',
    category: 'community',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'community.events',
    label: 'Server events',
    description: 'Create events, registrations, and check-ins without leaving the dashboard.',
    category: 'community',
    capability: 'events',
    available: true,
    enabled: false,
  },
  {
    key: 'community.achievements',
    label: 'Achievements',
    description: 'Create goals and celebrate community milestones.',
    category: 'community',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'management.invite_tracker',
    label: 'Invite tracker',
    description: 'See who brought new members to the server.',
    category: 'management',
    capability: 'insights',
    available: true,
    enabled: false,
  },
  {
    key: 'utility.help',
    label: 'Help',
    description: 'Explains modules and shows the next step for each team.',
    category: 'utility',
    capability: 'core',
    available: true,
    enabled: true,
  },
  {
    key: 'utility.reminders',
    label: 'Reminders',
    description: 'Schedule reminders for messages, tasks, and events.',
    category: 'utility',
    capability: 'events',
    available: true,
    enabled: false,
  },
  {
    key: 'utility.emojis',
    label: 'Emojis',
    description: 'Organizes and improves custom emoji usage.',
    category: 'utility',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'utility.embeds',
    label: 'Embeds',
    description: 'Creates rich messages for rules, announcements, and useful information.',
    category: 'utility',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'utility.search',
    label: 'Search',
    description: 'Search content, videos, and references without leaving the app.',
    category: 'utility',
    capability: 'utility',
    available: true,
    enabled: false,
  },
  {
    key: 'utility.temp_channels',
    label: 'Temporary channels',
    description: 'Creates voice channels that disappear when no longer used.',
    category: 'utility',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'social.twitch',
    label: 'Twitch alerts',
    description: 'Posts an alert when a channel starts streaming.',
    category: 'social',
    capability: 'alerts',
    available: true,
    enabled: false,
  },
  {
    key: 'social.youtube',
    label: 'YouTube alerts',
    description: 'Notifies the server when a new video is published.',
    category: 'social',
    capability: 'alerts',
    available: true,
    enabled: false,
    maturity: 'beta',
    configurable: true,
  },
  {
    key: 'social.instagram',
    label: 'Instagram alerts',
    description: 'Tracks new posts from selected accounts.',
    category: 'social',
    capability: 'alerts',
    available: true,
    maturity: 'blocked',
    configurable: true,
    enabled: false,
  },
  {
    key: 'social.tiktok',
    label: 'TikTok alerts',
    description: 'Notifies the server about new videos.',
    category: 'social',
    capability: 'alerts',
    available: true,
    maturity: 'blocked',
    configurable: true,
    enabled: false,
  },
  {
    key: 'social.rss',
    label: 'RSS Feeds',
    description: 'Turns any RSS feed into an automatic update.',
    category: 'social',
    capability: 'alerts',
    available: true,
    enabled: false,
  },
  {
    key: 'social.podcasts',
    label: 'Podcasts',
    description: 'Alerts you when a new podcast episode is published.',
    category: 'social',
    capability: 'alerts',
    available: true,
    enabled: false,
  },
  {
    key: 'social.kick',
    label: 'Kick alerts',
    description: 'Notifies the server when a creator starts streaming.',
    category: 'social',
    capability: 'alerts',
    available: true,
    maturity: 'blocked',
    configurable: true,
    enabled: false,
  },
  {
    key: 'social.bluesky',
    label: 'Bluesky alerts',
    description: 'Tracks new posts from selected profiles.',
    category: 'social',
    capability: 'alerts',
    available: true,
    enabled: false,
  },
  {
    key: 'community.birthdays',
    label: 'Birthdays',
    description: 'Celebrates birthdays automatically, with configurable privacy.',
    category: 'community',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'community.economy',
    label: 'Economy',
    description: 'Creates a virtual economy with rewards and progression.',
    category: 'community',
    capability: 'community',
    available: true,
    enabled: false,
  },
  {
    key: 'growth.monetization',
    label: 'Monetization',
    description: 'Prepares benefits and roles to support the server.',
    category: 'growth',
    capability: 'billing',
    available: true,
    maturity: 'blocked',
    configurable: true,
    enabled: false,
  },
  {
    key: 'web3.crypto_stats',
    label: 'Crypto statistics',
    description: 'Tracks digital currency indicators.',
    category: 'web3',
    capability: 'web3',
    available: true,
    enabled: false,
  },
  {
    key: 'web3.crypto_queries',
    label: 'Crypto queries',
    description: 'Queries cryptocurrency information inside the server.',
    category: 'web3',
    capability: 'web3',
    available: true,
    enabled: false,
  },
  {
    key: 'web3.gas_tracker',
    label: 'Gas tracker',
    description: 'Shows current network fees for the community.',
    category: 'web3',
    capability: 'web3',
    available: true,
    enabled: false,
    maturity: 'beta',
    configurable: true,
  },
  {
    key: 'web3.gating',
    label: 'Gating',
    description: 'Controls access and roles based on verified collections.',
    category: 'web3',
    capability: 'web3',
    available: true,
    maturity: 'blocked',
    configurable: true,
    enabled: false,
  },
];

// A disconnected production panel must never fall back to the demo catalogue
// with "available" or "active" states.  The Rust API is the source of truth;
// when it cannot be reached we keep the topics visible for navigation, but
// explicitly mark every one as blocked until the live guild state is loaded.
function unavailableFeatureCatalogue(): Feature[] {
  return demoFeatures.concat(additionalFeatures).map((feature) => ({
    ...feature,
    available: false,
    enabled: false,
    maturity: 'blocked',
    configurable: false,
    health: {
      operational: false,
      status: 'dependency_down',
      adapter: null,
      dependencies: ['Rust API'],
    },
    issues: [
      {
        path: '',
        code: 'feature_catalog_unavailable',
        message: 'Feature state unavailable until the Rust API reconnects.',
        severity: 'error',
      },
    ],
  }));
}

const featureCopy: Record<string, Pick<Feature, 'label' | 'description'>> = {
  ...Object.fromEntries(demoFeatures.concat(additionalFeatures).map(({ key, label, description }) =>
    [key, { label, description }])),
  'protection.antispam': {
    label: 'Spam protection',
    description: 'Detects flooding, repeated messages, and excessive mentions or links.',
  },
  'protection.antiscam': {
    label: 'Scam protection',
    description: 'Blocks suspicious links, invites, and phishing patterns.',
  },
};
function localizedFeature(feature: Feature): Feature {
  const source = featureCopy[feature.key] ?? feature;
  return { ...feature, label: helperT(`helper.feature.${feature.key}.label`, source.label), description: helperText(source.description) };
}

function normalizeFeatureSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim();
}
function localizedIssue(issue: { code?: string; message?: string }): string {
  return issue.code
    ? helperT(`helper.issue.${issue.code}`, helperText(issue.message ?? 'Latest error'))
    : helperText(issue.message ?? 'Latest error');
}
function presentFeature(feature: Feature): Feature {
  return featureCopy[feature.key] ? { ...feature, ...featureCopy[feature.key] } : feature;
}
const defaults: Record<string, FeatureConfig> = {
  'protection.antiscam': {
    blockInvites: true,
    blockedDomains: [],
    blockedKeywords: ['free nitro', 'steam gift', 'claim your prize', 'verify your wallet'],
    ignoredChannels: [],
    ignoredRoles: [],
    logChannel: '',
    timeoutSeconds: 300,
    alertOnly: false,
  },
  'protection.anti_raid': {
    joinThreshold: 10,
    windowSeconds: 10,
    incidentMinutes: 10,
    verification: 'high',
    pauseInvites: true,
    alertOnly: false,
    alertChannel: '',
  },
  'protection.join_gate': {
    minimumAccountDays: 7,
    requireAvatar: false,
    blockedNamePatterns: [],
    action: 'quarantine',
    verifiedRole: '',
    autoRole: '',
    logChannel: '',
  },
  'community.levels': {
    xpMin: 15,
    xpMax: 30,
    cooldownSeconds: 60,
    voiceXpEnabled: false,
    voiceXpPerMinute: 2,
    ignoredChannels: [],
    announceChannel: '',
    announceTemplate: '{member} reached level {level}!',
    stackRoles: true,
    levelRoles: [],
  },
  'community.leaderboard': {
    maxEntries: 10,
    public: true,
  },
  'community.starboard': {
    emoji: '⭐',
    threshold: 3,
    channel: '',
    allowSelfStar: false,
    ignoredChannels: [],
    ignoredRoles: [],
    includeImages: true,
  },
  'community.suggestions': {
    channel: '',
    anonymous: false,
    voteMode: 'up_down',
    cooldownHours: 24,
    requiredRole: '',
    staffChannel: '',
  },
  'community.giveaways': {
    defaultDurationHours: 24,
    defaultWinners: 1,
    requiredRole: '',
  },
  'support.tickets': {
    panelChannel: '',
    categoryId: '',
    staffRole: '',
    transcriptChannel: '',
    maxOpen: 1,
    closeAfterHours: 1,
    panelTitle: 'Need support?',
    panelDescription: 'Open a private ticket and the support team will help you.',
  },
  'support.welcome': {
    guideEnabled: false,
    steps: ['rules', 'introductions', 'channels'],
    rulesChannel: '',
    introductionsChannel: '',
    channelsChannel: '',
    channel: '',
    message: 'Welcome {member} to {server}!',
    sendDm: false,
    dmMessage: 'Hello {member}, welcome to {server}!',
    autoRole: '',
    delaySeconds: 0,
    farewellChannel: '',
    farewellMessage: 'Goodbye {member}. We hope to see you again!',
    templateId: '',
  },
  'support.welcome_channel': {
    channelId: '',
    message: 'Welcome {member}! Start with the rules, introduce yourself and check the server channels.',
    templateId: '',
  },
  'management.nickname': { nickname: '' },
  'management.workflows': {
    maxWorkflows: PREMIUM_WORKFLOWS,
    maxReplyLength: 1000,
    allowMentions: false,
  },
  'management.polls': {
    defaultDurationHours: 24,
    channel: '',
  },
  'insights.stats': {
    windowDays: 7,
    public: false,
    channelId: '',
    intervalMinutes: 15,
    nameTemplate: 'messages-{messages}',
  },
  'utility.emojis': {
    maxEntries: 50,
    animatedOnly: false,
    allowManagement: false,
  },
  'utility.embeds': {
    maxDescription: 2000,
    defaultColor: '',
    defaultFooter: '',
  },
  'utility.search': {
    maxResults: 5,
    allowWikipedia: true,
    allowAniList: true,
    allowBluesky: true,
    allowYouTube: true,
    allowTwitch: true,
  },
  'utility.temp_channels': {
    categoryId: '',
    nameTemplate: "{user}'s room",
    maxActive: 10,
  },
  'social.youtube': {
    sourceChannelId: '',
    targetChannelId: '',
    intervalSeconds: 300,
    messageTemplate: 'New video from {channel}: **{title}**\n{url}',
    mention: '',
  },
  'social.rss': {
    feedUrl: '',
    targetChannelId: '',
    intervalSeconds: 900,
    messageTemplate: 'New post in {feed}: **{title}**\n{url}',
    mention: '',
  },
  'social.podcasts': {
    feedUrl: '',
    targetChannelId: '',
    intervalSeconds: 900,
    messageTemplate: 'New episode from {feed}: **{title}**\n{url}',
    mention: '',
  },
  'social.twitch': {
    sourceLogin: '',
    targetChannelId: '',
    messageTemplate: '{broadcaster} is live!\nhttps://twitch.tv/{login}',
    mention: '',
  },
  'management.moderation': {
    requireReason: true,
    maxPurge: 100,
  },
  'management.custom_commands': {
    triggerPrefix: '!',
    ignoredChannels: [],
    staffOnly: false,
    maxTags: 100,
    maxResponseLength: 1000,
  },
  'management.audit': {
    threshold: 3,
    windowSeconds: 10,
    shadowMode: false,
    logChannel: '',
    includeContent: false,
  },
  'management.privacy': {
    allowMemberExport: true,
    allowMemberErase: true,
    maxExportBytes: 1000000,
  },
  // Templates use the dedicated StudioTemplate manager below.  Do not expose
  // generic JSON switches that are not part of the API's template contract.
  'management.templates': {},
  'community.role_panels': {
    channel: '',
    roleIds: [],
    panelTitle: 'Choose your roles',
    panelDescription: 'Select the options that fit your community.',
    maxRoles: 5,
    selectionMode: 'multiple',
    removeOnUnselect: true,
  },
  'community.events': {
    defaultDurationHours: 2,
    defaultCapacity: 0,
    announcementChannel: '',
    reminders: true,
    reminderHours: 1,
  },
  'utility.help': { showModules: true, showDashboard: true },
  'utility.reminders': {
    maxDelayHours: 168,
    maxTextLength: 500,
    timezone: 'UTC',
    notifyUser: true,
    allowRecurring: false,
    maxRecurrences: 12,
  },
};

const additionalSpecs: Record<string, SectionSpec[]> = {
  'community.leaderboard': [
    {
      title: 'Leaderboard privacy',
      description: 'Control how many members appear in the XP leaderboard.',
      fields: [
        {
          key: 'maxEntries',
          label: 'Members shown',
          kind: 'number',
          min: 1,
          max: 100,
        },
        { key: 'public', label: 'Show the leaderboard publicly', kind: 'toggle' },
      ],
    },
  ],
  'support.welcome_channel': [
    {
      title: 'First steps',
      description: 'Choose where new members find essential information.',
      fields: [
        { key: 'channelId', label: 'Join channel', kind: 'channel' },
        { key: 'message', label: 'First-steps message', kind: 'textarea', maxLength: 2000 },
        { key: 'templateId', label: 'Reusable template', kind: 'select', advanced: true },
      ],
    },
  ],
  'management.moderation': [
    {
      title: 'Moderation safety',
      description: 'Set guardrails used by manual moderation commands.',
      fields: [
        {
          key: 'requireReason',
          label: 'Require a reason',
          kind: 'toggle',
        },
        {
          key: 'maxPurge',
          label: 'Maximum purge count',
          kind: 'number',
          min: 1,
          max: 100,
        },
      ],
    },
  ],
  'management.custom_commands': [
    {
      title: 'Commands and responses',
      description: 'Create short responses for frequently asked questions.',
      fields: [
        { key: 'triggerPrefix', label: 'Command prefix', kind: 'text', maxLength: 3 },
        {
          key: 'maxTags',
          label: 'Maximum saved commands',
          kind: 'number',
          min: 1,
          max: 100,
          help: 'Limits how many responses this server can save.',
          advanced: true,
        },
      ],
    },
    {
      title: 'Usage rules',
      description: 'Control where and who can use the responses.',
      fields: [
        { key: 'ignoredChannels', label: 'channels ignored', kind: 'channels', advanced: true },
        { key: 'staffOnly', label: 'Staff only', kind: 'toggle', advanced: true },
        {
          key: 'maxResponseLength',
          label: 'Maximum response length',
          kind: 'number',
          min: 1,
          max: 2000,
          help: 'Prevents responses that are too long for Discord.',
        },
      ],
    },
  ],
  'management.audit': [
    {
      title: 'Change logging',
      description: 'Choose what your team can review.',
      fields: [
        { key: 'threshold', label: 'Actions before containment', kind: 'number', min: 2, max: 25 },
        { key: 'windowSeconds', label: 'Detection window (seconds)', kind: 'number', min: 3, max: 60 },
        { key: 'shadowMode', label: 'Shadow mode', kind: 'toggle' },
        { key: 'logChannel', label: 'Audit log channel (optional)', kind: 'channel', advanced: true },
        { key: 'includeContent', label: 'Include cached message content', kind: 'toggle', advanced: true },
      ],
    },
  ],
  'management.privacy': [
    {
      title: 'Member data controls',
      description: 'Choose which self-service privacy requests members can make.',
      fields: [
        { key: 'allowMemberExport', label: 'Allow member exports', kind: 'toggle' },
        { key: 'allowMemberErase', label: 'Allow member erasure', kind: 'toggle' },
        { key: 'maxExportBytes', label: 'Maximum export size', kind: 'number', min: 65536, max: 10000000 },
      ],
    },
  ],
  'social.tiktok': [
    {
      title: 'Tracked creator',
      description: 'Track videos from a creator who authorised Vozen through the Display API.',
      fields: [
        { key: 'username', label: 'Creator name', kind: 'text' },
        { key: 'targetChannelId', label: 'Discord channel', kind: 'channel' },
      ],
    },
    {
      title: 'Message',
      description: 'Define the format of video alerts.',
      fields: [
        { key: 'messageTemplate', label: 'message', kind: 'textarea', maxLength: 1800 },
        { key: 'mention', label: 'Optional mention', kind: 'text', advanced: true },
        { key: 'intervalSeconds', label: 'Interval (seconds)', kind: 'number', min: 900, max: 86400, advanced: true },
      ],
    },
  ],
  'social.instagram': [
    {
      title: 'Tracked account',
      description: 'Track posts from a professional account authorised by Meta.',
      fields: [
        { key: 'username', label: 'Username', kind: 'text' },
        { key: 'targetChannelId', label: 'Discord channel', kind: 'channel' },
      ],
    },
    {
      title: 'Message',
      description: 'Define the format of post alerts.',
      fields: [
        { key: 'messageTemplate', label: 'message', kind: 'textarea', maxLength: 1800 },
        { key: 'mention', label: 'Optional mention', kind: 'text', advanced: true },
        { key: 'intervalSeconds', label: 'Interval (seconds)', kind: 'number', min: 900, max: 86400, advanced: true },
      ],
    },
  ],
  'social.kick': [
    {
      title: 'Tracked channel',
      description: 'Track streams through the official Kick API when available.',
      fields: [
        { key: 'sourceHandle', label: 'Kick handle', kind: 'text', help: 'example: vozen (without @).' },
        { key: 'targetChannelId', label: 'Discord channel', kind: 'channel' },
      ],
    },
    {
      title: 'Message',
      description: 'Customise the stream alert.',
      fields: [
        { key: 'messageTemplate', label: 'message', kind: 'textarea', maxLength: 1800 },
        { key: 'mention', label: 'Optional mention', kind: 'text', advanced: true },
        { key: 'intervalSeconds', label: 'Interval (seconds)', kind: 'number', min: 300, max: 86400, advanced: true },
      ],
    },
  ],
  'growth.monetization': [
    {
      title: 'Server benefit',
      description: 'Defines the support product; server payments remain unavailable until Stripe Connect legal setup is complete.',
      fields: [
        { key: 'productName', label: 'Product name', kind: 'text' },
        { key: 'targetRoleId', label: 'Assigned role', kind: 'role' },
        { key: 'priceCents', label: 'Price (cents)', kind: 'number', min: 50, max: 100000, advanced: true },
        { key: 'currency', label: 'Currency', kind: 'select', options: [['eur', 'EUR'], ['usd', 'USD']], advanced: true },
        { key: 'trialDays', label: 'Trial period (days)', kind: 'number', min: 0, max: 90, advanced: true },
      ],
    },
  ],
  'web3.gating': [
    {
      title: 'Access rule',
      description: 'Configure read-only verification; never enter a seed phrase or private key.',
      fields: [
        { key: 'chain', label: 'Network', kind: 'select', options: [['ethereum', 'Ethereum'], ['polygon', 'Polygon'], ['base', 'Base']] },
        { key: 'contractAddress', label: 'Contract address', kind: 'text' },
        { key: 'assetType', label: 'Asset type', kind: 'select', options: [['erc20', 'ERC-20'], ['erc721', 'ERC-721'], ['erc1155', 'ERC-1155']] },
        { key: 'tokenId', label: 'Token ID', kind: 'text', advanced: true },
        { key: 'targetRoleId', label: 'Assigned role', kind: 'role' },
        { key: 'minimumBalance', label: 'Minimum balance', kind: 'number', min: 0, max: 1000000000, advanced: true },
        { key: 'intervalSeconds', label: 'Verification interval (seconds)', kind: 'number', min: 300, max: 86400, advanced: true },
      ],
    },
  ],
  'community.role_panels': [
    {
      title: 'Role selection panel',
      description: 'Prepare the message where members choose roles.',
      fields: [
        { key: 'channel', label: 'Panel channel', kind: 'channel' },
        { key: 'roleIds', label: 'Role options', kind: 'roles', max: 5 },
        { key: 'panelTitle', label: 'Panel title', kind: 'text' },
        { key: 'panelDescription', label: 'Panel description', kind: 'textarea' },
      ],
    },
    {
      title: 'Limits',
      description: 'Avoid excessive selections.',
      fields: [
          { key: 'maxRoles', label: 'Maximum roles per member', kind: 'number', min: 1, max: 5 },
        { key: 'selectionMode', label: 'Selection mode', kind: 'select', options: [['multiple', 'Several roles'], ['unique', 'One role']] },
        { key: 'removeOnUnselect', label: 'Remove role when unselected', kind: 'toggle' },
      ],
    },
  ],
  'community.events': [
    {
      title: 'Event defaults',
      description: 'Set defaults for creating events with fewer steps.',
      fields: [
        {
          key: 'defaultDurationHours',
          label: 'Default duration (hours)',
          kind: 'number',
          min: 1,
          max: 8760,
        },
        {
          key: 'defaultCapacity',
          label: 'Participant limit (optional)',
          help: '0 = unlimited.',
          kind: 'number',
          min: 0,
          max: 100000,
        },
        { key: 'announcementChannel', label: 'Announcement channel', kind: 'channel' },
      ],
    },
    {
      title: 'Follow-up',
      description: 'Helps members avoid missing the start.',
      fields: [
        { key: 'reminders', label: 'Send reminders', kind: 'toggle' },
        { key: 'reminderHours', label: 'Hours before the event', kind: 'number', min: 1, max: 168, advanced: true },
      ],
    },
  ],
  'utility.help': [
    {
      title: 'Help in the server',
      description: 'Choose how Helper explains its modules.',
      fields: [
        { key: 'showModules', label: 'Show module list', kind: 'toggle' },
        { key: 'showDashboard', label: 'Include dashboard link', kind: 'toggle' },
      ],
    },
  ],
  'utility.reminders': [
    {
      title: 'Reminders',
      description: 'Prepare consistent reminders for the community.',
      fields: [
        {
          key: 'maxDelayHours',
          label: 'Maximum delay (hours)',
          kind: 'number',
          min: 1,
          max: 8760,
        },
        { key: 'maxTextLength', label: 'Maximum message length', kind: 'number', min: 50, max: 500 },
        {
          key: 'timezone',
          label: 'Reminder timezone',
          kind: 'select',
          options: UTC_OFFSETS.map(offset => [offset, offset] as [string, string]),
        },
        { key: 'notifyUser', label: 'Mention the member when it fires', kind: 'toggle' },
        { key: 'allowRecurring', label: 'Allow recurring reminders', kind: 'toggle' },
        { key: 'maxRecurrences', label: 'Maximum repeats', kind: 'number', min: 1, max: 52 },
      ],
    },
  ],
};

const twitchSpec: SectionSpec[] = [
  {
    title: 'Tracked channel',
    description: 'Enter the Twitch channel name and validate it through the official API before publishing.',
    fields: [
      {
        key: 'sourceLogin',
        label: 'Twitch channel name',
        kind: 'text',
        help: 'Example: rexy40407 (without twitch.tv/).',
      },
      {
        key: 'targetChannelId',
        label: 'Discord channel ID',
        kind: 'text',
        help: 'The channel where the alert will be posted.',
      },
    ],
  },
  {
    title: 'Message',
    description: 'Customise the alert sent when the stream starts.',
    fields: [
      {
        key: 'messageTemplate',
        label: 'Alert message',
        kind: 'textarea',
        help: 'Variables: {broadcaster}, {login}, {url}, {stream_id}, {started_at}.',
      },
      {
        key: 'mention',
        label: 'Optional mention',
        kind: 'text',
        help: 'Empty, @here, @everyone, or the role mention.',
        advanced: true,
      },
    ],
  },
];
additionalSpecs['social.twitch'] = twitchSpec;
// Podcasts use the same validated RSS/Atom transport and editor, but keep a
// separate catalog key so the product surface is discoverable.
additionalSpecs['social.podcasts'] = additionalSpecs['social.rss'];
const spec = (key: string): SectionSpec[] => {
  const map: Record<string, SectionSpec[]> = {
    'protection.antiscam': [
      {
        title: 'Fraud detection',
        description: 'Controls how Helper responds to invites, domains, and suspicious phrases.',
        fields: [
          { key: 'blockInvites', label: 'Block unsolicited Discord invites', kind: 'toggle' },
          { key: 'blockedDomains', label: 'Blocked domains', kind: 'tags', advanced: true },
          { key: 'blockedKeywords', label: 'Blocked phrases', kind: 'tags', advanced: true },
          { key: 'timeoutSeconds', label: 'Timeout (seconds)', kind: 'number', min: 0, max: 86400, advanced: true },
          { key: 'alertOnly', label: 'Monitor only', kind: 'toggle', advanced: true },
        ],
      },
      {
        title: 'Exceptions and logging',
        description: 'Choose real server resources to reduce false positives.',
        fields: [
          { key: 'ignoredChannels', label: 'channels ignored', kind: 'channels', advanced: true },
          { key: 'ignoredRoles', label: 'roles ignored', kind: 'roles', advanced: true },
          { key: 'logChannel', label: 'Log channel', kind: 'channel', advanced: true },
        ],
      },
    ],
    'protection.anti_raid': bundledFeatureSchema('protection.anti_raid')!.sections as SectionSpec[],
    'protection.join_gate': [
      {
        title: 'Safe joining',
        description: 'Filter new accounts before granting full access.',
        fields: [
          {
            key: 'minimumAccountDays',
            label: 'Minimum account age (days)',
            kind: 'number',
            min: 0,
            max: 365,
          },
          { key: 'requireAvatar', label: 'Require an avatar', kind: 'toggle' },
          {
            key: 'action',
            label: 'Action for suspicious accounts',
            kind: 'select',
            options: [
              ['quarantine', 'Quarantine'],
              ['alert', 'Alert only'],
            ],
          },
        ],
      },
      {
        title: 'Roles and logging',
        description: 'Connect verification to your community flow.',
        fields: [
          { key: 'verifiedRole', label: 'Verified role', kind: 'text' },
          { key: 'autoRole', label: 'Initial role', kind: 'text' },
          {
            key: 'blockedNamePatterns',
            label: 'Blocked name patterns',
            kind: 'tags',
            advanced: true,
          },
          { key: 'logChannel', label: 'Log channel', kind: 'text', advanced: true },
        ],
      },
    ],
    'community.levels': [
      {
        title: 'Progression',
        description: 'Create the fair pace for active members.',
        fields: [
          { key: 'xpMin', label: 'XP minimum by message', kind: 'number', min: 1, max: 1000 },
          { key: 'xpMax', label: 'XP maximum by message', kind: 'number', min: 1, max: 2000 },
          {
            key: 'cooldownSeconds',
            label: 'Cooldown between messages (seconds)',
            kind: 'number',
            min: 0,
            max: 3600,
          },
          { key: 'voiceXpEnabled', label: 'Grant XP in voice channels', kind: 'toggle', advanced: true },
          {
            key: 'voiceXpPerMinute',
            label: 'XP per voice minute',
            kind: 'number',
            min: 0,
            max: 30,
            advanced: true,
          },
          { key: 'stackRoles', label: 'Stack level roles', kind: 'toggle' },
        ],
      },
      {
        title: 'messages and rewards',
        description: 'Customise announcements and roles without editing commands.',
        fields: [
          { key: 'announceChannel', label: 'Announcement channel', kind: 'channel' },
          {
            key: 'announceTemplate',
            label: 'Level-up message',
            kind: 'textarea',
            help: 'Variables: {member}, {level}, {server}.',
            advanced: true,
          },
          { key: 'ignoredChannels', label: 'channels without XP', kind: 'channels', advanced: true },
          { key: 'levelRoles', label: 'rewards by level', kind: 'tags', advanced: true },
        ],
      },
    ],
    'community.starboard': [
      {
        title: 'Highlights',
        description: 'Choose when the message deserves to appear in the special channel.',
        fields: [
          { key: 'emoji', label: 'Highlight emoji', kind: 'text', maxLength: 64 },
          { key: 'threshold', label: 'Required reactions', kind: 'number', min: 1, max: 100 },
          { key: 'channel', label: 'Starboard channel', kind: 'channel' },
        ],
      },
      {
        title: 'Community rules',
        description: 'Keep highlights relevant and safe.',
        fields: [
          {
            key: 'allowSelfStar',
            label: 'Allow the author reaction',
            kind: 'toggle',
            advanced: true,
          },
          { key: 'includeImages', label: 'Include images', kind: 'toggle', advanced: true },
          { key: 'ignoredChannels', label: 'channels ignored', kind: 'channels', advanced: true },
          { key: 'ignoredRoles', label: 'roles ignored', kind: 'roles', advanced: true },
        ],
      },
    ],
    'community.suggestions': [
      {
        title: 'Idea box',
        description: 'Define how members submit and vote on suggestions.',
        fields: [
          { key: 'channel', label: 'Suggestions channel', kind: 'text' },
          {
            key: 'voteMode',
            label: 'Voting mode',
            kind: 'select',
            options: [
              ['up_down', 'Support / oppose'],
              ['up_only', 'Support only'],
            ],
          },
          { key: 'anonymous', label: 'Allow anonymous suggestions', kind: 'toggle' },
        ],
      },
      {
        title: 'moderation',
        description: 'Give your team context and control over the flow.',
        fields: [
          {
            key: 'cooldownHours',
            label: 'Cooldown per member (hours)',
            kind: 'number',
            min: 0,
            max: 720,
            advanced: true,
          },
          { key: 'requiredRole', label: 'role required', kind: 'text', advanced: true },
          { key: 'staffChannel', label: 'Private staff channel', kind: 'text', advanced: true },
        ],
      },
    ],
    'community.giveaways': [
      {
        title: 'Default values',
        description: 'Speed up giveaway creation in Discord.',
        fields: [
          {
            key: 'defaultDurationHours',
            label: 'Default duration (hours)',
            kind: 'number',
            min: 1,
            max: 168,
          },
          {
            key: 'defaultWinners',
            label: 'Default winners',
            kind: 'number',
            min: 1,
            max: 20,
          },
          { key: 'requiredRole', label: 'role required', kind: 'role' },
        ],
      },
    ],
    'support.tickets': [
      {
        title: 'Support',
        description: 'Prepare the space for your team to answer members.',
        fields: [
          { key: 'panelChannel', label: 'Ticket panel channel', kind: 'channel', help: 'The public channel for the Open ticket button. Saving publishes or updates the panel in this channel; private tickets are created in the category below. Panels in other channels are kept when the plan allows several; with a limit of one, the panel moves to this channel.' },
          { key: 'categoryId', label: 'Ticket category', kind: 'category' },
          ticketStaffField,
          { key: 'transcriptChannel', label: 'Transcript channel', kind: 'channel' },
          { key: 'maxOpen', label: 'Open tickets per member', kind: 'number', min: 1, max: 10 },
        ],
      },
      {
        title: 'Opening panel',
        description: 'The first message should clearly explain the next step.',
        fields: [
          { key: 'panelTitle', label: 'Panel title', kind: 'text' },
          { key: 'panelDescription', label: 'Panel description', kind: 'textarea' },
          {
            key: 'closeAfterHours',
            label: 'Close after inactivity (hours)',
            kind: 'number',
            min: 1,
            max: 168,
            advanced: true,
          },
        ],
      },
    ],
    'support.welcome': [
      {
        title: 'Welcome message',
        description: 'Welcome members without editing code.',
        fields: [
          { key: 'guideEnabled', label: 'Add orientation buttons', kind: 'toggle', help: 'Add rules, introductions, channels and help buttons to the same welcome message.' },
          { key: 'steps', label: 'Guided steps', kind: 'tags', advanced: true, help: 'Choose from rules, introductions, channels and help.' },
          { key: 'rulesChannel', label: 'Rules channel (optional)', kind: 'channel', advanced: true },
          { key: 'introductionsChannel', label: 'Introductions channel (optional)', kind: 'channel', advanced: true },
          { key: 'channelsChannel', label: 'Channels guide (optional)', kind: 'channel', advanced: true },
          { key: 'channel', label: 'Public channel', kind: 'channel' },
          {
            key: 'message',
            label: 'Public message',
            kind: 'textarea',
            help: 'Variables: {member}, {server}, {count}.',
          },
          { key: 'delaySeconds', label: 'Delay (seconds)', kind: 'number', min: 0, max: 3600 },
        ],
      },
      {
        title: 'Private message and role',
        description: 'Complete onboarding for new members.',
        fields: [
          { key: 'sendDm', label: 'Send private message', kind: 'toggle' },
          { key: 'dmMessage', label: 'Private message', kind: 'textarea', advanced: true },
          { key: 'autoRole', label: 'Initial role', kind: 'role', advanced: true },
        ],
      },
      {
        title: 'leave and templates',
        description: 'Choose where farewells are posted and reuse an approved template.',
        fields: [
          { key: 'farewellChannel', label: 'Farewell channel', kind: 'channel', advanced: true },
          { key: 'farewellMessage', label: 'Farewell message', kind: 'textarea', advanced: true },
          { key: 'templateId', label: 'Reusable template', kind: 'select', advanced: true },
        ],
      },
    ],
    'management.nickname': [
      {
        title: 'Server name',
        description: "Choose how Helper appears in this server's member list.",
        fields: [
          {
            key: 'nickname',
            label: 'Helper nickname',
            kind: 'text',
            maxLength: 32,
            help: 'Up to 32 characters. Leave empty to remove the custom name.',
          },
        ],
      },
    ],
    'management.workflows': [
      {
        title: 'Automation safety limits',
        description: 'Bounded message automations keep your server responsive.',
        fields: [
          {
            key: 'maxWorkflows',
            label: 'Maximum workflows',
            kind: 'number',
            min: 1,
            max: 100,
          },
          {
            key: 'maxReplyLength',
            label: 'Maximum reply length',
            kind: 'number',
            min: 1,
            max: 1500,
          },
          { key: 'allowMentions', label: 'Allow mentions in replies', kind: 'toggle' },
        ],
      },
    ],
    'management.polls': [
      {
        title: 'Polls',
        description: 'Set defaults for quick polls.',
        fields: [
          { key: 'channel', label: 'Default channel', kind: 'channel' },
          {
            key: 'defaultDurationHours',
            label: 'Default duration (hours)',
            kind: 'number',
            min: 1,
            max: 168,
          },
        ],
      },
    ],
    'insights.stats': [
      {
        title: 'Server statistics',
        description: 'Control the period, visibility and optional live counter channel for server statistics.',
        fields: [
          { key: 'windowDays', label: 'Reporting window (days)', kind: 'number', min: 1, max: 30 },
          { key: 'public', label: 'Show publicly', kind: 'toggle' },
          { key: 'channelId', label: 'Live counter channel', kind: 'channel' },
          {
            key: 'intervalMinutes',
            label: 'Counter refresh (minutes)',
            kind: 'number',
            min: 5,
            max: 1440,
            advanced: true,
          },
          { key: 'nameTemplate', label: 'Channel name template', kind: 'text', maxLength: 100 },
        ],
      },
    ],
    'utility.emojis': [
      {
        title: 'Emoji inventory',
        description: 'List custom emojis safely, with optional staff-only rename and delete controls.',
        fields: [
          { key: 'maxEntries', label: 'Emojis shown', kind: 'number', min: 1, max: 100 },
          { key: 'animatedOnly', label: 'Only animated emojis', kind: 'toggle' },
          {
            key: 'allowManagement',
            label: 'Allow staff to rename or delete emojis',
            kind: 'toggle',
            advanced: true,
          },
        ],
      },
    ],
    'utility.embeds': [
      {
        title: 'Safe embed publishing',
        description: 'Publish bounded embeds with mentions disabled by default.',
        fields: [
          { key: 'maxDescription', label: 'Maximum description length', kind: 'number', min: 1, max: 4000 },
          { key: 'defaultColor', label: 'Default colour (hex)', kind: 'text', maxLength: 7 },
          { key: 'defaultFooter', label: 'Default footer', kind: 'text', maxLength: 2048 },
        ],
      },
    ],
    'utility.search': [
      {
        title: 'Approved search sources',
        description: 'Search is limited to documented providers; arbitrary URLs are never fetched.',
        fields: [
          { key: 'maxResults', label: 'Results per search', kind: 'number', min: 1, max: 5 },
          { key: 'allowWikipedia', label: 'Wikipedia', kind: 'toggle' },
          { key: 'allowAniList', label: 'AniList', kind: 'toggle' },
          { key: 'allowBluesky', label: 'Bluesky', kind: 'toggle' },
          { key: 'allowYouTube', label: 'YouTube', kind: 'toggle' },
          { key: 'allowTwitch', label: 'Twitch', kind: 'toggle' },
        ],
      },
    ],
    'utility.temp_channels': [
      {
        title: 'Temporary voice rooms',
        description: 'Create bounded rooms with a predictable name and optional category.',
        fields: [
          { key: 'categoryId', label: 'Category', kind: 'category' },
          { key: 'nameTemplate', label: 'Room name template', kind: 'text', maxLength: 80 },
          { key: 'maxActive', label: 'Maximum active rooms', kind: 'number', min: 1, max: 50 },
        ],
      },
    ],
    'social.rss': [
      {
        title: 'Tracked feed',
        description: 'Enter the public RSS or Atom feed and validate it before saving.',
        fields: [
          {
            key: 'feedUrl',
            label: 'RSS/Atom feed URL',
            kind: 'text',
            help: 'Use an HTTPS URL for the public feed.',
          },
          {
            key: 'targetChannelId',
            label: 'Discord channel ID',
            kind: 'text',
            help: 'The channel where the publication will be sent.',
          },
          {
            key: 'intervalSeconds',
            label: 'Check every (seconds)',
            kind: 'number',
            min: 300,
            max: 86400,
          },
        ],
      },
      {
        title: 'Message',
        description: 'Customise the alert without exposing credentials.',
        fields: [
          {
            key: 'messageTemplate',
            label: 'Alert message',
            kind: 'textarea',
            help: 'Variables: {feed}, {title}, {url}, {published_at}.',
          },
          {
            key: 'mention',
            label: 'Optional mention',
            kind: 'text',
            help: 'Empty, @here, @everyone, or the role mention.',
            advanced: true,
          },
        ],
      },
    ],
    'social.youtube': [
      {
        title: 'Tracked channel',
        description: 'Enter the YouTube channel ID and validate it before saving.',
        fields: [
          {
            key: 'sourceChannelId',
            label: 'YouTube channel ID',
            kind: 'text',
            help: 'Use the ID that usually starts with UC…',
          },
          {
            key: 'targetChannelId',
            label: 'Discord channel ID',
            kind: 'text',
            help: 'The channel where the alert will be posted.',
          },
          {
            key: 'intervalSeconds',
            label: 'Check every (seconds)',
            kind: 'number',
            min: 300,
            max: 86400,
          },
        ],
      },
      {
        title: 'Message',
        description: 'Customise the alert without exposing the API key.',
        fields: [
          {
            key: 'messageTemplate',
            label: 'Alert message',
            kind: 'textarea',
            help: 'Variables: {title}, {url}, {channel}, {published_at}.',
          },
          {
            key: 'mention',
            label: 'Optional mention',
            kind: 'text',
            help: 'Empty, @here, @everyone, or the role mention.',
            advanced: true,
          },
        ],
      },
    ],
  };
  // Keep the offline preview aligned with the Rust adapter contracts.  When
  // the API is available it is still the source of truth; these entries only
  // prevent the fallback page from rendering fields that the runtime ignores.
  if (key === 'insights.stats') {
    return [
      {
        title: 'Server statistics',
        description: 'Control the reporting window and an optional live counter channel.',
        fields: [
          { key: 'windowDays', label: 'Reporting window (days)', kind: 'number', min: 1, max: 30 },
          { key: 'public', label: 'Show publicly', kind: 'toggle' },
          { key: 'channelId', label: 'Live counter channel', kind: 'text' },
          { key: 'intervalMinutes', label: 'Counter refresh (minutes)', kind: 'number', min: 5, max: 1440, advanced: true },
          { key: 'nameTemplate', label: 'Channel name template', kind: 'text', maxLength: 100 },
        ] as FieldSpec[],
      },
    ];
  }
  if (key === 'web3.gas_tracker') {
    return [
      {
        title: 'Gas tracker',
        description: 'Publish read-only gas prices from an approved HTTPS RPC.',
        fields: [
          { key: 'network', label: 'Network', kind: 'select', options: [['ethereum', 'Ethereum'], ['polygon', 'Polygon'], ['arbitrum', 'Arbitrum'], ['base', 'Base']] },
          { key: 'targetChannelId', label: 'Discord channel', kind: 'text' },
          { key: 'intervalSeconds', label: 'Update interval (seconds)', kind: 'number', min: 300, max: 86400 },
          { key: 'messageTemplate', label: 'Statistics message', kind: 'textarea', advanced: true },
        ] as FieldSpec[],
      },
    ];
  }
  if (key === 'web3.crypto_stats' || key === 'web3.crypto_queries') {
    const stats = key === 'web3.crypto_stats';
    return [
      {
        title: stats ? 'Crypto statistics' : 'Crypto queries',
        description: 'Use the official CoinGecko read-only API with bounded symbols and results.',
        fields: [
          { key: 'coinIds', label: 'CoinGecko IDs', kind: 'text' },
          { key: 'currency', label: 'Currency', kind: 'text' },
          ...(stats
            ? [{ key: 'targetChannelId', label: 'Discord channel', kind: 'text' }, { key: 'intervalSeconds', label: 'Update interval (seconds)', kind: 'number', min: 300, max: 86400 }, { key: 'messageTemplate', label: 'Statistics message', kind: 'textarea', advanced: true }]
            : [{ key: 'maxResults', label: 'Maximum results', kind: 'number', min: 1, max: 10, advanced: true }]),
        ] as FieldSpec[],
      },
    ];
  }
  if (key === 'social.bluesky') {
    return [
      {
        title: 'Bluesky alerts',
        description: 'Poll a public profile through the official Bluesky AppView API.',
        fields: [
          { key: 'sourceHandle', label: 'Bluesky handle', kind: 'text' },
          { key: 'targetChannelId', label: 'Discord channel', kind: 'text' },
          { key: 'intervalSeconds', label: 'Polling interval (seconds)', kind: 'number', min: 300, max: 86400 },
          { key: 'messageTemplate', label: 'Alert message', kind: 'textarea', advanced: true },
          { key: 'mention', label: 'Optional mention', kind: 'text', advanced: true },
        ] as FieldSpec[],
      },
    ];
  }
  return (
    map[key] ??
    additionalSpecs[key] ?? [
      {
        title: 'Configuration',
        description: 'Adjust this feature for your server.',
        fields: [
          { key: 'notes', label: 'Team notes', kind: 'textarea' },
          { key: 'alertOnly', label: 'Alert only', kind: 'toggle' },
        ],
      },
    ]
  );
};

function parseRoute(hash: string): Route {
  const value = hash.replace(/^#/, '') || '/';
  if (value === '/' || value === '') return { page: 'overview' };
  if (value === '/servers') return { page: 'servers' };
  if (value === '/quick-setup') return { page: 'quick-setup' };
  if (value === '/features' || value === '/config') return { page: 'features' };
  if (value === '/activity') return { page: 'activity' };
  if (value === '/bot-profile') return { page: 'bot-profile' };
  if (value === '/rank-card' || value === '/config/studio.rank_card') return { page: 'detail', key: 'community.levels' };
  if (value.startsWith('/config/'))
    return { page: 'detail', key: canonicalWelcomeKey(decodeURIComponent(value.slice('/config/'.length))) };
  return { page: 'overview' };
}

const quickSetupSteps: Array<{ key: QuickSetupStepKey; feature: string; label: string; description: string }> = [
  { key: 'welcome', feature: 'support.welcome', label: 'Welcome newcomers', description: 'Message, channel, and initial role.' },
  { key: 'roles', feature: 'community.role_panels', label: 'Let members choose roles', description: 'Role dashboard with buttons.' },
  { key: 'moderation', feature: 'management.moderation', label: 'Basic moderation', description: 'Consistent records and actions.' },
  { key: 'protection', feature: 'protection.antispam', label: 'Automated protection', description: 'Anti-spam and anti-raid profiles.' },
];
function quickStepLabel(step: (typeof quickSetupSteps)[number]): string {
  return helperText(step.label);
}
function quickStepDescription(step: (typeof quickSetupSteps)[number]): string {
  return helperText(step.description);
}

const externalProviderForFeature = (key: string): ExternalProvider | null => {
  if (key === 'social.tiktok') return 'tiktok';
  if (key === 'social.instagram') return 'instagram';
  if (key === 'social.kick') return 'kick';
  if (key === 'social.bluesky') return 'bluesky';
  return null;
};

const externalSourceKey = (provider: ExternalProvider): string => {
  if (provider === 'tiktok' || provider === 'instagram') return 'username';
  return 'sourceHandle';
};

function defaultQuickSetupState(guildId: string): QuickSetupState {
  return {
    guildId,
    status: 'not_started',
    currentStep: 'welcome',
    revision: 0,
    steps: quickSetupSteps.map(({ key }) => ({ key, status: 'pending' })),
    createdResources: [],
  };
}

type QuickSetupFeatureDefaults = Partial<{
  welcome: FeatureConfig;
  roles: FeatureConfig;
  moderation: FeatureConfig;
  antiRaid: FeatureConfig;
  antiSpam: FeatureConfig;
}>;

function quickSetupDraft(
  featureDefaults: QuickSetupFeatureDefaults,
  useLocalCompatibilityDefaults: boolean,
): Record<QuickSetupStepKey, FeatureConfig> {
  // In the deployed panel the adapter response is authoritative.  The old
  // catalogue remains available only for the explicit local preview so a
  // disconnected designer preview does not pretend to be a server schema.
  const legacy = (key: string) => (useLocalCompatibilityDefaults ? defaults[key] ?? {} : {});
  const api = (key: keyof QuickSetupFeatureDefaults) => featureDefaults[key] ?? {};
  return {
    welcome: { ...legacy('support.welcome'), ...api('welcome'), mode: 'recommended', createChannel: true },
    roles: {
      ...legacy('community.role_panels'),
      ...api('roles'),
      template: 'notifications',
      createChannel: true,
      roleNames: startingPointRoleNames('notifications'),
    },
    moderation: { ...legacy('management.moderation'), ...api('moderation') },
    protection: { profile: 'balanced', logChannel: '', createChannel: true },
  };
}

function WorkspaceSkeleton({picker = true}: {picker?: boolean}) {
  const pulse = (className: string) => <span className={`helper-skeleton__pulse ${className}`} aria-hidden="true" />;
  if (picker) return (
    <div className="workspace-standalone workspace-app workspace-standalone--helper workspace-standalone--helper-picker">
      <EcosystemTopbar />
      <main id="vp-picker" className="vozen-server-picker vp-loading" role="status" aria-live="polite" aria-busy="true">
        <span className="vp-sr">{helperText('Preparing your workspace. Checking your session and server access.')}</span>
        <div className="vp-intro" aria-hidden="true"><div><div className="vp-product"><span className="vp-pulse vp-loading-mark" /><span className="vp-pulse vp-loading-product" /></div><div className="vp-title vp-loading-title vp-pulse">{helperText('Your servers')}.</div></div><div className="vp-symbol"><i className="vp-pulse vp-loading-orb" /><span /><span /></div></div>
        <div className="vp-list" aria-hidden="true">{[0,1,2,3].map(index=><div className="vp-server" key={index}><span className="vp-avatar vp-pulse" /><span className="vp-pulse vp-loading-name" /><span className="vp-arrow vp-pulse" /></div>)}</div>
        <div className="vp-add" aria-hidden="true"><span className="vp-pulse vp-loading-add" /></div>
      </main>
    </div>
  );
  return (
    <div className="workspace-standalone workspace-app workspace-standalone--helper workspace-loading">
      <EcosystemTopbar />
      <main className="workspace-standalone__content" role="status" aria-live="polite" aria-busy="true">
        <span className="helper-skeleton__sr">{helperText('Preparing your workspace. Checking your session and server access.')}</span>
        <div className="helper-skeleton">
          <aside className="helper-skeleton__sidebar" aria-hidden="true">
            {pulse('helper-skeleton__product-mark')}
            {pulse('helper-skeleton__server-label')}
            {pulse('helper-skeleton__server-select')}
            <div className="helper-skeleton__nav">
              {[0, 1, 2, 3, 4, 5].map((item) => (
                <span className="helper-skeleton__nav-row" key={item}>
                  {pulse('helper-skeleton__nav-icon')}
                  {pulse('helper-skeleton__nav-copy')}
                </span>
              ))}
            </div>
          </aside>
          <section className="helper-skeleton__main" aria-hidden="true">
            {pulse('helper-skeleton__eyebrow')}
            {pulse('helper-skeleton__heading')}
            {pulse('helper-skeleton__subheading')}
            <div className="helper-skeleton__hero">
              <div className="helper-skeleton__hero-copy">
                {pulse('helper-skeleton__hero-title')}
                {pulse('helper-skeleton__hero-line')}
                {pulse('helper-skeleton__hero-button')}
              </div>
              <div className="helper-skeleton__hero-list">
                {[0, 1, 2].map((item) => (
                  <span className="helper-skeleton__hero-row" key={item}>
                    {pulse('helper-skeleton__hero-number')}
                    {pulse('helper-skeleton__hero-row-copy')}
                  </span>
                ))}
              </div>
            </div>
            <div className="helper-skeleton__metrics">
              {[0, 1, 2, 3].map((item) => pulse('helper-skeleton__metric'))}
            </div>
            <div className="helper-skeleton__cards">
              {[0, 1, 2].map((item) => (
                <span className="helper-skeleton__card" key={item}>
                  {pulse('helper-skeleton__card-icon')}
                  {pulse('helper-skeleton__card-title')}
                  {pulse('helper-skeleton__card-copy')}
                </span>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

// Set by the check before saving: Anti-raid is saved, but it has no role to hold anybody with.
const NOBODY_HELD = 'quarantine_role_missing';
type SavedFeature = Awaited<ReturnType<typeof api.saveFeature>> & { warning?: string };
type ServerData = { [K in 'features' | 'stats' | 'quotas' | 'rankCard']: Awaited<ReturnType<(typeof api)[K]>> };
const serverDataParts: Array<keyof ServerData> = ['features', 'stats', 'quotas', 'rankCard'];

function App() {
  const locale = useHelperLocale();
  const [youtubeSubscriptions, setYoutubeSubscriptions] = useState<YouTubeSubscription[]>([]);
  const [rssSubscriptions, setRssSubscriptions] = useState<RssSubscription[]>([]);
  const [twitchSubscriptions, setTwitchSubscriptions] = useState<TwitchSubscription[]>([]);
  const [externalSubscriptions, setExternalSubscriptions] = useState<
    Partial<Record<ExternalProvider, ExternalSubscription[]>>
  >({});
  const [studioTemplates, setStudioTemplates] = useState<StudioTemplate[]>([]);
  const [route, setRoute] = useState<Route>(() => parseRoute(panelRoute()));
  const [me, setMe] = useState<Me | null>(null);
  const [workspaceAttempt, setWorkspaceAttempt] = useState(0);
  const [workspaceError, setWorkspaceError] = useState(false);
  const [guilds, setGuilds] = useState<Guild[]>(() => (localPreviewMode ? demoGuilds : []));
  const [guildContextState, setGuildContext] = useState<GuildContext | null>(null);
  const guildContext = guildContextState?.guildId === me?.guildId ? guildContextState : null;
  const [guildContextLoading, setGuildContextLoading] = useState(false);
  const [guildContextError, setGuildContextError] = useState(false);
  const [guildContextRetry, setGuildContextRetry] = useState(0);
  const needsGuildContext = route.page !== 'servers';
  const [quickSetup, setQuickSetup] = useState<QuickSetupState | null>(null);
  const [quickSetupDefaults, setQuickSetupDefaults] = useState<QuickSetupFeatureDefaults>({});
  const [quickSetupLoad, setQuickSetupLoad] = useState<{ loading: boolean; failed: Array<keyof QuickSetupFeatureDefaults>; revisions: Partial<Record<keyof QuickSetupFeatureDefaults, number>> }>({ loading: true, failed: [], revisions: {} });
  const [quickSetupError, setQuickSetupError] = useState(false);
  const [quickSetupRetry, setQuickSetupRetry] = useState(0);
  // Servers whose introduction was shown on this page: browser storage can be blocked.
  const quickSetupIntroShown = useRef(new Set<string>());
  const [features, setFeatures] = useState<Feature[]>(() =>
    localPreviewMode ? demoFeatures.concat(additionalFeatures).map(presentFeature) : [],
  );
  // False until the API answered: an empty list and a failed request look alike in `features`.
  const [featuresKnown, setFeaturesKnown] = useState(localPreviewMode);
  const featuresRef = useRef(features);
  featuresRef.current = features;
  // Null until the API answered: a guess would look like a real number or plan.
  const [stats, setStats] = useState<{ totalCases: number } | null>(localPreviewMode ? { totalCases: 0 } : null);
  const [quota, setQuota] = useState<ServerData['quotas'] | null>(localPreviewMode ? { plan: 'Free', limits: {}, usage: {} } : null);
  const [missingData, setMissingData] = useState<Array<keyof ServerData>>([]);
  const dataLoad = useRef<LoadGuard | null>(null);
  const [rankConfig, setRankConfig] = useState(defaultRankCard);
  const [savedRankConfig, setSavedRankConfig] = useState(defaultRankCard);
  const rankLoadedRef = useRef(localPreviewMode);
  const [rankLoadFailed, setRankLoadFailed] = useState(false);
  const [detailConfig, setDetailConfig] = useState<FeatureConfig>({});
  const [detailDefaults, setDetailDefaults] = useState<FeatureConfig | null>(null);
  const [savedDetailConfig, setSavedDetailConfig] = useState<FeatureConfig>({});
  const [detailSchema, setDetailSchema] = useState<FeatureSchema | null>(null);
  const [detailEnabled, setDetailEnabled] = useState(false);
  const [detailRevision, setDetailRevision] = useState(0);
  // The level card can arrive after an edit: a draft made without it must never publish the default card.
  type SettingsDraft = { config: FeatureConfig; enabled: boolean; rank: RankCardConfig; rankLoaded: boolean };
  const detailDraftRef = useRef<SettingsDraft>({ config: detailConfig, enabled: detailEnabled, rank: rankConfig, rankLoaded: rankLoadedRef.current });
  detailDraftRef.current = { config: detailConfig, enabled: detailEnabled, rank: rankConfig, rankLoaded: rankLoadedRef.current };
  const autosaveRef = useRef<ReturnType<typeof createAutosave<SettingsDraft, SavedFeature>> | null>(null);
  const autosaveOwner = useRef('');
  const rolePanelMessage = useRef<string | null>(null);
  const rolePanelPublishRequested = useRef(false);
  const rolePanelUnpublished = useRef(false);
  const formOwner = `${me?.id}:${me?.guildId}:${route.page}:${route.key}`;
  const formOwnerRef = useRef(formOwner);
  formOwnerRef.current = formOwner;
  const [autosaveState, setAutosaveState] = useState<AutosaveState | null>(null);
  const [saveFailure, setSaveFailure] = useState<SaveFailure | null>(null);
  const [signInOpened, setSignInOpened] = useState(false);
  const blockedNavigation = useRef<(() => void) | null>(null);
  const saveErrorCard = useRef<HTMLDivElement>(null);
  const [providerHealth, setProviderHealth] = useState<ProviderSubscriptionHealth | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'auth' | 'no_servers' | 'saving'>(
    'loading',
  );
  const [message, setMessage] = useState<HelperMessage>('');
  const [switchError, setSwitchError] = useState<HelperMessage>('');
  useEffect(() => { setSwitchError(''); }, [route.page]);
  const [simulation, setSimulation] = useState<SimulationDraft | null>(null);
  const testingRef = useRef(false);
  const [testing, setTesting] = useState(false);
  useEffect(() => { setSimulation(null); }, [route.page, route.key, me?.guildId]);
  useEffect(() => { setExpectedGuild(localPreviewMode ? null : me?.guildId ?? null); }, [me?.guildId]);
  useEffect(() => { setGuildChangedText(helperText('The configuration changed in another session. Reload before editing again; your draft is still here.')); }, [locale]);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const sectionsTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => { const close = (event: KeyboardEvent) => { if(event.key === 'Escape' && sectionsOpen) { setSectionsOpen(false); sectionsTrigger.current?.focus(); } }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, [sectionsOpen]);
  const [search, setSearch] = useState(() => new URLSearchParams(location.search).get('q') || '');
  const [filter, setFilter] = useState<Category>(() => { const value=new URLSearchParams(location.search).get('category'); return categories.find(item=>item.id===value)?.id || 'all'; });
  useEffect(()=>{const url=new URL(location.href); if(search)url.searchParams.set('q',search);else url.searchParams.delete('q');if(filter!=='all'||url.searchParams.has('category'))url.searchParams.set('category',filter);history.replaceState(history.state,'',url);},[search,filter]);
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState(false);
  const [detailRetry, setDetailRetry] = useState(0);
  const switchingGuild = useRef(false);
  const repairingDetail = useRef(false);

  useEffect(() => {
    syncHelperDocumentLocale();
    document.title = helperText('Vozen Helper — Panel');
  }, [locale]);

  const navigate = (path: string) => {
    setSectionsOpen(false);
    void (async () => {
      if (autosaveRef.current && !(await autosaveRef.current.flush())) { blockedNavigation.current = () => navigate(path); saveErrorCard.current?.focus(); return; }
      const next = parseRoute(path);
      if (panelRoute() === path) setRoute(next);
      else navigatePanel(path);
    })();
  };
  useEffect(() => {
    let activeUrl = `${window.location.pathname}${window.location.search}`;
    const onRoute = async () => {
      const next = panelRoute();
      if (autosaveRef.current && !(await autosaveRef.current.flush())) {
        window.history.pushState(null, '', activeUrl); blockedNavigation.current = () => { navigatePanel(next); };
        return;
      }
      if (next !== panelRoute()) return;
      setRoute(parseRoute(next));
      normalizePanelRoute();
      activeUrl = `${window.location.pathname}${window.location.search}`;
    };
    const events = ['hashchange', 'popstate', PANEL_ROUTE_EVENT];
    for (const event of events) window.addEventListener(event, onRoute);
    return () => { for (const event of events) window.removeEventListener(event, onRoute); };
  }, []);
  useEffect(() => {
    // Internal navigation flushes first. A reload/closing the tab must not
    // discard a pending or failed draft without the browser's warning.
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!autosaveRef.current?.hasUnsaved()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, []);
  useEffect(() => {
    autosaveRef.current = null;
    autosaveOwner.current = '';
    rolePanelMessage.current = null;
    rolePanelPublishRequested.current = false;
    rolePanelUnpublished.current = false;
    setAutosaveState(null);
  }, [formOwner]);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.querySelector<HTMLElement>('[data-route-heading]')?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [route.page, route.key]);
  useEffect(() => {
    if (localPreviewMode) {
      setMe({
        id: 'demo',
        guildId: 'demo',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        dbOk: true,
      });
      setStatus('ready');
      return;
    }
    const load = createLoadGuard();
    void (async () => {
      try {
        // The server picker only needs the signed session and the user's guilds.
        // Establish those first, then hydrate the full dashboard in the
        // background. Every request shares this guard so leaving the panel
        // cannot leave an old response writing into a new route.
        let nextMe = await api.meOrBootstrap({ signal: load.signal });
        const nextGuilds = { guilds: readWorkspaceGuilds(await api.guilds({ signal: load.signal })) };
        if (!load.isCurrent()) return;

        const added = addedGuild(installReturnPending(), nextMe.guildId, nextGuilds.guilds);
        const selectedGuild = added?.id ?? preferredGuild(guildStorage(), nextMe.id, nextMe.guildId, nextGuilds.guilds);
        if (selectedGuild !== nextMe.guildId) {
          await api.switchGuild(selectedGuild);
          if (!load.isCurrent()) return;
          nextMe = await api.me({ signal: load.signal });
          if (nextMe.guildId !== selectedGuild) throw new Error('guild_switch_mismatch');
        }
        if (!load.isCurrent()) return;
        requireWorkspaceGuild(nextMe, nextGuilds.guilds);
        rememberGuild(guildStorage(), nextMe.id, nextMe.guildId);
        setMe(nextMe);
        setGuilds(nextGuilds.guilds);
        restoreOAuthReturnHash();
        setStatus('ready');
        clearInstallReturn();
        if (added) setMessage(() => () => helperText('Helper was added to {server}.', { server: added.name }));

        if (parseRoute(panelRoute()).page === 'servers') return;
        void loadServerData(nextMe.guildId);
      } catch (cause) {
        if (!load.isCurrent() || isAbortError(cause)) return;
        setMessage(() => () => (errorText(cause, helperText('Could not load the dashboard.'))));
        if (cause instanceof ApiError && cause.status === 401) {
          setMe(null);
          setGuilds([]);
          setStatus('auth');
        } else if (cause instanceof NoHelperServersError) {
          setMe(null);
          setGuilds([]);
          setStatus('no_servers');
        } else {
          setWorkspaceError(true);
          setStatus('error');
        }
      }
    })();
    return () => { load.dispose(); dataLoad.current?.dispose(); };
  }, [workspaceAttempt]);
  useEffect(() => {
    if (!me || route.page === 'servers') return;
    const guildId = me?.guildId ?? 'demo';
    if (localPreviewMode) {
      try {
        const stored = localStorage.getItem(`vh_quick_setup_${guildId}`);
        setQuickSetup(
          stored ? (JSON.parse(stored) as QuickSetupState) : defaultQuickSetupState(guildId),
        );
      } catch {
        setQuickSetup(defaultQuickSetupState(guildId));
      }
      setGuildContext({
        guildId,
        name: guilds[0]?.name ?? 'Demo server',
        permissions: 'demo',
        channels: [
          { id: 'demo-general', name: 'geral', type: 'text' },
          { id: 'demo-rules', name: 'rules', type: 'text' },
        ],
        roles: [{ id: 'demo-member', name: 'Member', position: 1 }],
        hierarchy: { known: true },
        capabilities: { channelSelectors: true, roleSelectors: true, permissionPreflight: true },
        stale: false,
      });
      setQuickSetupDefaults({
        welcome: defaults['support.welcome'],
        roles: defaults['community.role_panels'],
        moderation: defaults['management.moderation'],
        antiRaid: defaults['protection.anti_raid'],
        antiSpam: defaults['protection.antispam'],
      });
      setQuickSetupLoad({ loading: false, failed: [], revisions: {} });
      return;
    }
    setQuickSetupError(false);
    setQuickSetupLoad({ loading: true, failed: [], revisions: {} });
    const load = createLoadGuard();
    void api
      .quickSetup({ signal: load.signal })
      .then((result) => {
        if (!load.isCurrent()) return;
        if (result.guildId !== guildId) throw new Error('guild_changed');
        setQuickSetup(result);
      })
      .catch((cause) => {
        if (load.isCurrent() && !isAbortError(cause)) setQuickSetupError(true);
      });
    // Quick Setup is a composition of real feature adapters.  Fetch their
    // defaults from Rust instead of reconstructing a second schema in React.
    void Promise.all(
      [
        ['welcome', 'support.welcome'],
        ['roles', 'community.role_panels'],
        ['moderation', 'management.moderation'],
        ['antiRaid', 'protection.anti_raid'],
        ['antiSpam', 'protection.antispam'],
      ].map(async ([name, key]) => {
        try {
          const detail = await api.feature(key, { signal: load.signal });
          if (detail.guildId !== guildId) throw new Error('guild_changed');
          // While the plan is unknown the answer has only the defaults, and applying them would replace the saved settings.
          if (detail.health?.issues?.some((issue) => issue.code === PLAN_UNAVAILABLE)) throw new Error(PLAN_UNAVAILABLE);
          return [name, { ...(detail.defaults ?? {}), ...detail.config }, detail.revision ?? 0, true] as const;
        } catch {
          return [name, {}, 0, false] as const;
        }
      }),
    ).then((entries) => {
      if (load.isCurrent()) {
        setQuickSetupDefaults(Object.fromEntries(entries.map(([name, config]) => [name, config])) as QuickSetupFeatureDefaults);
        setQuickSetupLoad({ loading: false,
          failed: entries.filter(([, , , ok]) => !ok).map(([name]) => name as keyof QuickSetupFeatureDefaults),
          revisions: Object.fromEntries(entries.filter(([, , , ok]) => ok).map(([name, , revision]) => [name, revision])) });
      }
    });
    return () => load.dispose();
  }, [me?.guildId, guilds, route.page, quickSetupRetry]);
  useEffect(() => {
    if (localPreviewMode || !me || !needsGuildContext) return;
    const load = createLoadGuard();
    setGuildContext(null);
    setGuildContextError(false);
    setGuildContextLoading(true);
    void loadGuildResources(
      (signal) => api.guildContext({ signal }), me.guildId, load.signal,
    ).then((result) => {
      if (load.isCurrent()) setGuildContext(result);
    }).catch((cause) => {
      if (load.isCurrent() && !isAbortError(cause)) setGuildContextError(true);
    }).finally(() => {
      if (load.isCurrent()) setGuildContextLoading(false);
    });
    return () => load.dispose();
  }, [me?.guildId, needsGuildContext, guildContextRetry]);
  useEffect(() => {
    if (route.page !== 'overview' || !quickSetup || quickSetup.status !== 'not_started') return;
    if (quickSetupIntroShown.current.has(quickSetup.guildId)) return;
    quickSetupIntroShown.current.add(quickSetup.guildId);
    const key = `vh_quick_setup_intro_${quickSetup.guildId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      /* storage optional */
    }
    navigatePanel('#/quick-setup');
  }, [route.page, quickSetup]);
  useEffect(() => {
    if (!localPreviewMode && me && route.page !== 'servers') {
      const load = createLoadGuard();
      const fromThisServer = (result: { guildId: string }) => load.isCurrent() && result.guildId === me.guildId;
      void api
        .youtubeSubscriptions({ signal: load.signal })
        .then((result) => { if (fromThisServer(result)) setYoutubeSubscriptions(result.subscriptions); })
        .catch(() => undefined);
      void api
        .rssSubscriptions({ signal: load.signal })
        .then((result) => { if (fromThisServer(result)) setRssSubscriptions(result.subscriptions); })
        .catch(() => undefined);
      void api
        .twitchSubscriptions({ signal: load.signal })
        .then((result) => { if (fromThisServer(result)) setTwitchSubscriptions(result.subscriptions); })
        .catch(() => undefined);
      (['tiktok', 'instagram', 'kick', 'bluesky'] as ExternalProvider[]).forEach((provider) => {
        void api
          .externalSubscriptions(provider, { signal: load.signal })
          .then((result) => {
            if (fromThisServer(result)) {
              setExternalSubscriptions((current) => ({ ...current, [provider]: result.subscriptions }));
            }
          })
          .catch(() => undefined);
      });
      return () => load.dispose();
    }
    return undefined;
  }, [me?.guildId, route.page]);
  useEffect(() => {
    if (route.page !== 'detail' || !route.key || (!localPreviewMode && !me)) return;
    const featureKey = route.key;
    setDetailLoading(true);
    setDetailError(false);
    setDetailSchema(null);
    // The Rust adapter remains the source of truth for live values and
    // publishing. A versioned bundled contract keeps Anti-raid editable when
    // the detail endpoint is temporarily unavailable or omits its schema.
    const fallback = localPreviewMode ? defaults[featureKey] ?? {} : {};
    const recoverySchema = bundledFeatureSchema(featureKey);
    if (localPreviewMode) {
      setDetailSchema(null);
      setDetailConfig({ ...fallback });
      setDetailDefaults(null);
      setSavedDetailConfig({ ...fallback });
      setDetailEnabled(features.find((item) => item.key === featureKey)?.enabled ?? false);
      setDetailLoading(false);
      return;
    }
    const load = createLoadGuard();
    void api
      .feature(featureKey, { signal: load.signal })
      .then((result) => {
        if (!load.isCurrent()) return;
        if (result.guildId !== me?.guildId) throw new Error('guild_changed');
        const resolvedSchema = result.schema ?? recoverySchema;
        if (!resolvedSchema) throw new Error('feature_contract_unavailable');
        setDetailSchema(resolvedSchema);
        const answeredDefaults = featureDefaults(featureKey, result.defaults);
        const apiDefaults = answeredDefaults ?? {};
        setDetailDefaults(answeredDefaults ?? null);
        // Prefer the live adapter contract. The bundled contract is limited to
        // Anti-raid and mirrors the adapter version; it never replaces the API
        // for reads, writes or entitlement checks.
        const resolvedConfig = resolvedSchema
          ? configForSchema(
              resolvedSchema,
              recoverySchema ? { ...(defaults[featureKey] ?? {}), ...apiDefaults } : apiDefaults,
              result.config,
            )
          : localPreviewMode
            ? { ...fallback, ...apiDefaults, ...result.config }
            : { ...apiDefaults, ...result.config };
        setDetailConfig(resolvedConfig);
        setSavedDetailConfig(resolvedConfig);
        setDetailEnabled(result.enabled);
        setDetailRevision(result.revision ?? 0);
        setFeatures((items) => {
          const current = items.find((item) => item.key === featureKey);
          const premiumRequired = result.premiumRequired ?? current?.premium_required;
          const premiumUnlocked = result.premiumUnlocked ?? current?.premium_unlocked;
          const runningWithoutPremium = result.runningWithoutPremium ?? false;
          const planIssues = (result.health?.issues ?? []).filter((issue) => issue.code === PLAN_UNAVAILABLE);
          const planChanged = planUnknown(current) !== planIssues.length > 0;
          if (
            !current ||
            (current.enabled === result.enabled &&
              current.premium_required === premiumRequired &&
              current.premium_unlocked === premiumUnlocked &&
              Boolean(current.running_without_premium) === runningWithoutPremium &&
              !planChanged)
          ) {
            return items;
          }
          return items.map((item) =>
            item.key === featureKey
              ? {
                  ...item,
                  enabled: result.enabled,
                  premium_required: premiumRequired,
                  premium_unlocked: premiumUnlocked,
                  running_without_premium: runningWithoutPremium,
                  ...(planChanged ? {
                    health: result.health ?? item.health,
                    issues: [...(item.issues ?? []).filter((issue) => issue.code !== PLAN_UNAVAILABLE), ...planIssues],
                  } : {}),
                }
              : item,
          );
        });
      })
      .catch((cause) => {
        if (!load.isCurrent() || isAbortError(cause)) return;
        const recoveryConfig = recoverySchema
          ? configForSchema(recoverySchema, defaults[featureKey] ?? {}, {})
          : localPreviewMode
            ? { ...fallback }
            : {};
        setDetailError(true);
        setDetailSchema(null);
        setDetailConfig(recoveryConfig);
        setSavedDetailConfig(recoveryConfig);
        setDetailEnabled(featuresRef.current.find((item) => item.key === featureKey)?.enabled ?? false);
        setDetailRevision(0);
      })
      .finally(() => {
        if (load.isCurrent()) setDetailLoading(false);
      });
    return () => load.dispose();
  }, [route.page, route.key, me?.guildId, detailRetry]);
  useEffect(() => {
    if (
      !me ||
      route.page !== 'detail' ||
      !route.key ||
      !['management.templates', 'support.welcome', 'support.welcome_channel'].includes(route.key) ||
      localPreviewMode
    ) return;
    const load = createLoadGuard();
    void api
      .studioTemplates({ signal: load.signal })
      .then((result) => { if (load.isCurrent()) setStudioTemplates(result.templates); })
      .catch((cause) => {
        if (load.isCurrent() && !isAbortError(cause)) setStudioTemplates([]);
      });
    return () => load.dispose();
  }, [route.page, route.key, me?.guildId]);
  useEffect(() => {
    const subscription = route.key === 'social.youtube' ? youtubeSubscriptions[0] : undefined;
    if (route.page === 'detail' && route.key === 'social.youtube' && subscription) {
      setDetailConfig((current) => ({
        ...current,
        sourceChannelId: subscription.sourceChannelId,
        targetChannelId: subscription.targetChannelId,
        messageTemplate: subscription.messageTemplate,
        mention: subscription.mention,
        intervalSeconds: subscription.intervalSeconds,
      }));
      setSavedDetailConfig((current) => ({
        ...current,
        sourceChannelId: subscription.sourceChannelId,
        targetChannelId: subscription.targetChannelId,
        messageTemplate: subscription.messageTemplate,
        mention: subscription.mention,
        intervalSeconds: subscription.intervalSeconds,
      }));
      setDetailEnabled(subscription.enabled);
    }
  }, [route.page, route.key, youtubeSubscriptions]);
  useEffect(() => {
    const subscription =
      route.key === 'social.rss' || route.key === 'social.podcasts'
        ? rssSubscriptionFor(route.key, rssSubscriptions)
        : undefined;
    if (
      route.page === 'detail' &&
      (route.key === 'social.rss' || route.key === 'social.podcasts') &&
      subscription
    ) {
      setDetailConfig((current) => ({
        ...current,
        feedUrl: subscription.feedUrl,
        targetChannelId: subscription.targetChannelId,
        messageTemplate: subscription.messageTemplate,
        mention: subscription.mention,
        intervalSeconds: subscription.intervalSeconds,
      }));
      setSavedDetailConfig((current) => ({
        ...current,
        feedUrl: subscription.feedUrl,
        targetChannelId: subscription.targetChannelId,
        messageTemplate: subscription.messageTemplate,
        mention: subscription.mention,
        intervalSeconds: subscription.intervalSeconds,
      }));
      setDetailEnabled(subscription.enabled);
    }
  }, [route.page, route.key, rssSubscriptions]);
  useEffect(() => {
    const subscription = route.key === 'social.twitch' ? twitchSubscriptions[0] : undefined;
    if (route.page === 'detail' && route.key === 'social.twitch' && subscription) {
      setDetailConfig((current) => ({
        ...current,
        sourceLogin: subscription.sourceLogin,
        targetChannelId: subscription.targetChannelId,
        messageTemplate: subscription.messageTemplate,
        mention: subscription.mention,
      }));
      setSavedDetailConfig((current) => ({
        ...current,
        sourceLogin: subscription.sourceLogin,
        targetChannelId: subscription.targetChannelId,
        messageTemplate: subscription.messageTemplate,
        mention: subscription.mention,
      }));
      setDetailEnabled(subscription.enabled);
    }
  }, [route.page, route.key, twitchSubscriptions]);
  useEffect(() => {
    setProviderHealth(null);
    if (localPreviewMode || route.page !== 'detail') return;
    const load = createLoadGuard();
    const loadProviderHealth = async () => {
      try {
        let health: ProviderSubscriptionHealth | null = null;
        const feed = rssSubscriptionFor(route.key, rssSubscriptions);
        if (route.key === 'social.youtube' && youtubeSubscriptions[0]) {
          health = await api.youtubeHealth(youtubeSubscriptions[0].id, { signal: load.signal });
        } else if (feed) {
          health = await api.rssHealth(feed.id, { signal: load.signal });
        } else if (route.key === 'social.twitch' && twitchSubscriptions[0]) {
          health = await api.twitchHealth(twitchSubscriptions[0].id, { signal: load.signal });
        }
        if (load.isCurrent()) setProviderHealth(health);
      } catch (cause) {
        if (load.isCurrent() && !isAbortError(cause)) setProviderHealth(null);
      }
    };
    void loadProviderHealth();
    return () => {
      load.dispose();
    };
  }, [route.page, route.key, youtubeSubscriptions, rssSubscriptions, twitchSubscriptions]);
  useEffect(() => {
    const provider = route.key ? externalProviderForFeature(route.key) : null;
    const subscription = provider ? externalSubscriptions[provider]?.[0] : undefined;
    if (route.page !== 'detail' || !provider || !subscription) return;
    const sourceKey = externalSourceKey(provider);
    const sourceValue = subscription[sourceKey as keyof ExternalSubscription];
    setDetailConfig((current) => ({
      ...current,
      [sourceKey]: typeof sourceValue === 'string' ? sourceValue : '',
      targetChannelId: subscription.targetChannelId,
      messageTemplate: subscription.messageTemplate,
      mention: subscription.mention,
      intervalSeconds: subscription.intervalSeconds,
    }));
    setSavedDetailConfig((current) => ({
      ...current,
      [sourceKey]: typeof sourceValue === 'string' ? sourceValue : '',
      targetChannelId: subscription.targetChannelId,
      messageTemplate: subscription.messageTemplate,
      mention: subscription.mention,
      intervalSeconds: subscription.intervalSeconds,
    }));
    setDetailEnabled(subscription.enabled);
  }, [route.page, route.key, externalSubscriptions]);

  const currentGuild = guilds.find((guild) => guild.id === me?.guildId);
  const premiumGuildRef = useRef(me?.guildId);
  premiumGuildRef.current = me?.guildId;
  const premiumGuildId = me?.guildId;
  const needsPremiumAction = (route.page === 'features' || route.page === 'detail')
    && features.some(feature => feature.premium_required && !feature.premium_unlocked && !planUnknown(feature));
  const [serverPremium, setServerPremium] = useState<{ guildId: string; status: PremiumSeatStatus | null } | null>(null);
  useEffect(() => {
    if (!needsPremiumAction || !premiumGuildId || localPreviewMode) return;
    let cancelled = false;
    api.premiumServer().then(
      status => { if (!cancelled) setServerPremium({ guildId: premiumGuildId, status }); },
      () => { if (!cancelled) setServerPremium({ guildId: premiumGuildId, status: null }); },
    );
    return () => { cancelled = true; };
  }, [needsPremiumAction, premiumGuildId]);
  async function refreshPremiumFeatures() {
    const updated = await api.features();
    if (updated.guildId !== premiumGuildId || premiumGuildRef.current !== premiumGuildId) {
      throw new Error('guild_changed');
    }
    setFeatures(visibleWelcomeFeatures(updated.features).map(presentFeature));
    setFeaturesKnown(true);
  }
  async function recheckPlan() {
    // A page locked by the missing answer has no settings yet: read it again too.
    if (planUnknown(currentFeature)) setDetailRetry(value => value + 1);
    try {
      await refreshPremiumFeatures();
      if (route.page === 'quick-setup') setQuickSetupRetry(value => value + 1);
    } catch (cause) {
      setMessage(() => () => errorText(cause));
    }
  }
  // Only the switch is sent: a locked page has no settings, and saving it would replace the stored ones.
  async function turnOffLockedFeature(key: string) {
    const result = await api.updateFeature(key, false);
    if (result.guildId !== premiumGuildId || premiumGuildRef.current !== premiumGuildId) throw new Error('guild_changed');
    setFeatures(items => items.map(item => item.key === key ? { ...item, enabled: false, running_without_premium: false } : item));
    const feature = featuresRef.current.find(item => item.key === key);
    setMessage(() => () => helperText('{feature} was turned off.', { feature: feature ? localizedFeature(feature).label : helperText('Feature') }));
  }
  const seatStatus = serverPremium?.guildId === premiumGuildId ? serverPremium?.status : null;
  const premiumAction = premiumGuildId && seatStatus && (seatStatus.pass_active || seatStatus.guild_premium) ? (
    <PremiumBannerSwitch key={premiumGuildId} guildId={premiumGuildId} guildName={currentGuild?.name ?? ''}
      onActivated={refreshPremiumFeatures} featureAction />
  ) : seatStatus || localPreviewMode ? (
    <a className="secondary full feature-premium-link" href="/premium#plans">{helperText('View Premium')}</a>
  ) : (
    <a className="secondary full feature-premium-link" href="/account/">{helperT('helper.premiumManage', 'Manage Premium')}</a>
  );
  const currentFeature = features.find((item) => item.key === route.key);
  const isProtectionDetail = route.page === 'detail' &&
    (route.key === 'protection.antispam' || route.key === 'protection.antiscam' ||
      route.key === 'protection.anti_raid' || route.key === 'protection.join_gate' ||
      route.key === 'management.moderation' || route.key === 'management.audit' || route.key === 'support.welcome' || route.key === 'support.tickets' || route.key === 'community.role_panels' ||
      hasFeatureLayout(route.key));
  const detailDirty = JSON.stringify(detailConfig) !== JSON.stringify(savedDetailConfig);
  const rankDirty = JSON.stringify(rankConfig) !== JSON.stringify(savedRankConfig);
  const dirty =
    route.page === 'detail' ? detailDirty || (route.key === 'community.levels' && rankDirty) : route.page === 'rank-card' ? rankDirty : false;
  const filteredFeatures = useMemo(() => {
    const unique = Array.from(new Map(features.map((item) => [item.key, item])).values());
    const queryTokens = normalizeFeatureSearchText(search).split(/\s+/).filter(Boolean);
    return unique.filter(
      (item) => {
        if (filter !== 'all' && item.category !== filter) return false;
        if (!queryTokens.length) return true;

        const translated = localizedFeature(item);
        const searchText = normalizeFeatureSearchText(
          [item.key, item.label, item.description, translated.label, translated.description]
            .filter(Boolean)
            .join(' '),
        );
        return queryTokens.every((token) => searchText.includes(token));
      },
    );
  }, [features, filter, search, locale]);
  async function loadServerData(guildId: string, parts = serverDataParts) {
    dataLoad.current?.dispose();
    const load = createLoadGuard();
    dataLoad.current = load;
    setMissingData([]);
    const options = { signal: load.signal };
    // Another tab may have moved the shared session: an answer about another server counts as missing.
    const ofThisServer = <T extends { guildId: string }>(answer: T): T => {
      if (answer.guildId !== guildId) throw new Error('guild_changed');
      return answer;
    };
    await loadParts<ServerData>(parts, {
      features: async () => ofThisServer(await api.features(options)),
      stats: async () => ofThisServer(await api.stats(options)),
      quotas: () => api.quotas(options),
      rankCard: async () => ofThisServer(await api.rankCard(options)),
    }, load, (loaded, missing, retrying) => {
      if (loaded.features) {
        setFeatures(visibleWelcomeFeatures(loaded.features.features).map(presentFeature));
        setFeaturesKnown(true);
      } else if (missing.includes('features')) {
        // Do not present stale/demo state as the real guild catalogue. Keep
        // the topics discoverable, but make every state explicitly blocked
        // so a failed API request cannot lead to a misleading publish action.
        setFeatures(visibleWelcomeFeatures(unavailableFeatureCatalogue()).map(presentFeature));
        setFeaturesKnown(false);
      }
      if (loaded.stats) setStats(loaded.stats);
      if (loaded.quotas) setQuota(loaded.quotas);
      if (loaded.rankCard) { setRankConfig(loaded.rankCard.config); setSavedRankConfig(loaded.rankCard.config); rankLoadedRef.current = true; setRankLoadFailed(false); }
      else if (missing.includes('rankCard')) { rankLoadedRef.current = false; setRankLoadFailed(true); }
      if (!retrying) setMissingData(missing);
    });
  }
  async function switchGuild(guildId: string, nextPath?: string) {
    if (switchingGuild.current || status === 'saving') return;
    if (autosaveRef.current && !(await autosaveRef.current.flush())) { blockedNavigation.current = () => void switchGuild(guildId, nextPath); saveErrorCard.current?.focus(); return; }
    if (localPreviewMode) {
      setMe((current) => (current ? { ...current, guildId } : current));
      if (nextPath) navigate(nextPath);
      return;
    }
    try {
      switchingGuild.current = true;
      setStatus('loading');
      await api.switchGuild(guildId);
      if (me) rememberGuild(guildStorage(), me.id, guildId);
      if (nextPath) navigatePanel(nextPath);
      window.location.reload();
    } catch (cause) {
      switchingGuild.current = false;
      // A lost response may still have rotated the shared cookie: ask the server which guild is active now.
      let actual: Me | null = null;
      let meError: unknown = null;
      try { actual = await api.me(); } catch (error) { meError = error; }
      if (!actual) {
        setMe(null);
        if (meError instanceof ApiError && meError.status === 401) setStatus('auth');
        else { setWorkspaceError(true); setStatus('error'); }
        return;
      }
      if (actual.id === me?.id && actual.guildId === guildId) {
        rememberGuild(guildStorage(), actual.id, actual.guildId);
        if (nextPath) navigatePanel(nextPath);
        window.location.reload();
        return;
      }
      if (actual.id === me?.id && actual.guildId === me?.guildId) {
        setStatus('ready');
        const reason = () => `${helperText('Could not switch server.')} ${errorText(cause)}`;
        if (route.page === 'servers') setSwitchError(() => reason);
        else setMessage(() => reason);
        return;
      }
      setMe(null);
      // Another account owns the session now: the account page decides what happens next.
      if (actual.id !== me?.id) setStatus('auth');
      else { setWorkspaceError(true); setStatus('error'); }
    }
  }
  function settingsNames(key: string): SettingsNames {
    return {
      field: name => {
        const field = key === route.key ? detailSchema?.sections.flatMap(section => section.fields).find(item => item.key === name) : undefined;
        return field && { ...field, label: shownFieldLabel(field as FieldSpec, key) };
      },
      feature: name => {
        const feature = featuresRef.current.find(item => item.key === name);
        return feature && localizedFeature(feature).label;
      },
    };
  }
  function editSettings(next: Partial<SettingsDraft>, delay = 0) {
    if (!route.key || detailLoading || detailError || repairingDetail.current) return;
    const draft = { ...detailDraftRef.current, ...next };
    detailDraftRef.current = draft;
    setDetailConfig(draft.config);
    setDetailEnabled(draft.enabled);
    if (next.rank) setRankConfig(next.rank);
    if (!autosaveRef.current || autosaveOwner.current !== formOwner) {
      const key = route.key;
      const owner = formOwner;
      const guildId = me?.guildId;
      autosaveOwner.current = owner;
      autosaveRef.current = createAutosave({
        revision: detailRevision,
        write: async (sent, revision) => {
          if (formOwnerRef.current !== owner || switchingGuild.current) throw new Error('guild_changed');
          const publishPanel = key === 'community.role_panels' && rolePanelPublishRequested.current;
          rolePanelPublishRequested.current = false;
          return publishSettings(key, guildId, sent, revision, publishPanel);
        },
        saved: (result, sent, latest) => {
          if (formOwnerRef.current !== owner) return;
          setFeatures(items => items.map(item => item.key === key ? { ...item, enabled: result.enabled, discordApply: result.discordApply } : item));
          setSavedDetailConfig(result.config);
          setDetailRevision(result.revision ?? detailRevision);
          if (key === 'community.levels' && sent.rankLoaded && 'rankCard' in result.config) setSavedRankConfig(sent.rank);
          // An earlier response acknowledges only its own snapshot. It must
          // not reset fields that were edited while that request was running.
          if (latest) {
            setDetailConfig(result.config);
            setDetailEnabled(result.enabled);
            detailDraftRef.current = { ...sent, config: result.config, enabled: result.enabled };
          }
          if (publicationText(result.discordApply)) setMessage(() => () => (publicationText(result.discordApply) ?? ''));
          else if (result.warning) setMessage(() => () => (errorText(result.warning)));
        },
        state: (state, error) => {
          if (formOwnerRef.current !== owner) return;
          setAutosaveState(state);
          setStatus(state === 'saving' ? 'saving' : 'ready');
          if (state === 'saving') setMessage('');
          if (state !== 'error') { setSaveFailure(null); blockedNavigation.current = null; }
          if (state === 'error') {
            const kind = saveFailureKind(error);
            setSaveFailure(kind);
            const reason = () => kind === 'conflict'
              ? helperText('The configuration changed in another session. Reload before editing again; your draft is still here.')
              : kind === 'auth'
              ? helperText('Your session expired. Sign in again.')
              : error instanceof SettingsIssuesError
              ? settingsIssuesText(error.issues, settingsNames(key))
              : errorText(error);
            setMessage(() => () => (`${helperText('Changes not saved.')} ${reason()}`));
          }
        },
      });
    }
    if (route.key === 'community.role_panels') { rolePanelUnpublished.current = true; if (delay === 0) rolePanelPublishRequested.current = true; }
    autosaveRef.current.enqueue(draft, delay);
  }
  function editField(key: string, value: unknown) {
    const field = detailSchema?.sections.flatMap(section => section.fields).find(item => item.key === key);
    const discrete = ['toggle', 'select', 'channel', 'channels', 'role', 'roles', 'category'].includes(field?.kind ?? '');
    editSettings({ config: { ...detailDraftRef.current.config, [key]: value } }, discrete || typeof value === 'boolean' ? 0 : 400);
  }
  async function publishSettings(key: string, guildId: string | undefined, sent: SettingsDraft, revision: number, publishPanel: boolean): Promise<SavedFeature> {
      const publishConfig = key === 'community.levels'
        ? levelsPublishConfig(sent.config, sent.rank, { premium: rankCardUnlocked(featuresRef.current), loaded: sent.rankLoaded })
        : { ...sent.config };
      let warning: string | undefined;
      if (!localPreviewMode) {
        const preflight = await api.featurePreflight(key, publishConfig, sent.enabled);
        if (preflight.guildId !== guildId) throw new Error('guild_changed');
        if (!preflight.ok) throw new SettingsIssuesError(preflight.issues);
        warning = preflight.issues.find(issue => issue.code === NOBODY_HELD)?.code;
      }
      const result: SavedFeature = localPreviewMode
        ? { key, guildId: guildId ?? 'demo', enabled: sent.enabled, config: publishConfig, revision }
        : { ...await api.saveFeature(key, sent.enabled, publishConfig, revision), warning };
      if (result.guildId !== guildId) throw new Error('guild_changed');
      return publishPanel ? publishRolePanel(guildId, sent, result) : result;
  }
  // Publishes stored role panel settings in Discord. `result` is the answer that stored them.
  async function publishRolePanel(guildId: string | undefined, sent: Pick<SettingsDraft, 'config' | 'enabled'>, result: SavedFeature): Promise<SavedFeature> {
      if (
        !localPreviewMode &&
        sent.enabled &&
        typeof sent.config.channel === 'string' && sent.config.channel !== '' &&
        Array.isArray(sent.config.roleIds) &&
        sent.config.roleIds.length > 0
      ) {
        try {
        const existingPanels = await api.rolePanels();
        const panelPayload = {
          channel: sent.config.channel,
          title: String(sent.config.panelTitle ?? 'Choose your roles'),
          description: String(sent.config.panelDescription ?? ''),
          roleIds: sent.config.roleIds.map(String),
          selectionMode: sent.config.selectionMode === 'unique' ? ('unique' as const) : ('multiple' as const),
          removeOnUnselect: sent.config.removeOnUnselect !== false,
        };
        if (existingPanels.guildId !== guildId) throw new Error('guild_changed');
        const target = rolePanelTarget(existingPanels.panels, rolePanelMessage.current, panelPayload);
        // Told once per edit: without this, every blur would save again and repeat the message.
        if (target.action === 'ambiguous') { rolePanelUnpublished.current = false; return { ...result, discordApply: { applied: false, code: 'role_panel_ambiguous' } }; }
        // Known from here on, even if Discord refuses it: the next edits can make the form look like another panel.
        if (target.action === 'update') rolePanelMessage.current = target.messageId;
        const published = target.action === 'update'
          ? await api.updateRolePanel(target.messageId, panelPayload)
          : await api.createRolePanel(panelPayload);
        rolePanelMessage.current = published.messageId;
        rolePanelUnpublished.current = false;
        // The API republishes the feature config when it publishes a panel, which bumps the revision.
        if (typeof published.revision === 'number') return { ...result, revision: published.revision };
        const fresh = await api.feature(result.key).catch(() => null);
        if (fresh && fresh.guildId === guildId && typeof fresh.revision === 'number') return { ...result, revision: fresh.revision };
        } catch (cause) {
          // The configuration write already succeeded. Preserve its revision
          // even if publishing the Discord message failed, instead of retrying
          // the whole write with an obsolete revision or creating duplicates.
          const plan = cause instanceof ApiError && (cause.code === 'role_panel_quota_exceeded' || cause.code === PLAN_UNAVAILABLE);
          return { ...result, discordApply: { applied: false, code: plan ? cause.code : 'role_panel_publish_failed', messageId: rolePanelMessage.current ?? undefined } };
        }
      } else {
        // Nothing to publish (disabled, no channel or no roles): leaving a field must not save again.
        rolePanelUnpublished.current = false;
      }
      return result;
  }
  // Puts a published panel, or an empty new one, in the form. Nothing is saved until the next edit.
  async function chooseRolePanel(panel: RolePanelRecord | null): Promise<boolean> {
    const owner = formOwner;
    await flushDetail();
    if (formOwnerRef.current !== owner || repairingDetail.current || autosaveRef.current?.hasUnsaved()) return false;
    rolePanelMessage.current = panel ? panel.message_id : NEW_ROLE_PANEL;
    rolePanelUnpublished.current = false;
    const config = { ...detailDraftRef.current.config, ...(panel ? {
      channel: panel.channel_id ?? '', roleIds: panel.role_ids ?? [],
      panelTitle: panel.title ?? '', panelDescription: panel.description ?? '',
      selectionMode: panel.selection_mode === 'unique' ? 'unique' : 'multiple', removeOnUnselect: panel.remove_on_unselect !== false,
    } : {
      // The API refuses an empty list of roles, so a new panel starts without one, like the default settings.
      channel: '', roleIds: undefined,
      panelTitle: detailDefaults?.panelTitle, panelDescription: detailDefaults?.panelDescription,
      selectionMode: detailDefaults?.selectionMode, removeOnUnselect: detailDefaults?.removeOnUnselect,
    }) };
    detailDraftRef.current = { ...detailDraftRef.current, config };
    setDetailConfig(config);
    setAutosaveState(null); setMessage('');
    return true;
  }
  // A repaired panel has a new message; without the deleted one, the form describes a panel that is not published yet.
  function replaceRolePanel(messageId: string, next: string | null) {
    if (rolePanelMessage.current === messageId) rolePanelMessage.current = next ?? NEW_ROLE_PANEL;
    // The deleted panel may be the one in the form: while it is remembered, the form cannot replace the one that is left.
    else if (next === null && rolePanelMessage.current === null) rolePanelMessage.current = messageId;
    // A refused publication remembers its panel as well.
    setFeatures(items => items.map(item => item.key === 'community.role_panels' && item.discordApply?.messageId === messageId
      ? { ...item, discordApply: { ...item.discordApply, messageId: next ?? NEW_ROLE_PANEL } } : item));
  }
  async function retrySave() {
    const writer = autosaveRef.current;
    // Signing in started a session on the first server of the account; bring it back to this one first.
    if (saveFailure === 'auth') await api.renewSession();
    if (autosaveRef.current !== writer) return;
    // The save that failed already used up the request to publish the role panel.
    if (rolePanelUnpublished.current) rolePanelPublishRequested.current = true;
    await writer?.retry();
  }
  function dropDraft(resume: boolean) {
    autosaveRef.current?.discard();
    autosaveRef.current = null; autosaveOwner.current = '';
    rolePanelMessage.current = null;
    setAutosaveState(null); setSaveFailure(null); setMessage('');
    setRankConfig(savedRankConfig);
    setDetailRetry(value => value + 1);
    const next = blockedNavigation.current; blockedNavigation.current = null;
    if (resume) next?.();
  }
  async function flushDetail() {
    const writer = autosaveRef.current;
    if (!writer || !(await writer.flush())) return;
    // Text is saved while typing but published to Discord once, when the field loses focus.
    if (route.key !== 'community.role_panels' || !rolePanelUnpublished.current || autosaveRef.current !== writer) return;
    rolePanelPublishRequested.current = true;
    writer.enqueue(detailDraftRef.current, 0);
    await writer.flush();
  }
  // Repairing the feature does not reach the role panels in Discord. One that could not be published is sent
  // again from the stored settings; otherwise the published panel is repaired as it is.
  async function repairRolePanel(result: SavedFeature): Promise<SavedFeature> {
    const failed = featuresRef.current.find(item => item.key === result.key)?.discordApply;
    if (rolePanelCanBeSentAgain(failed)) {
      rolePanelMessage.current = failed?.messageId ?? null;
      return publishRolePanel(me?.guildId, result, result);
    }
    const chosen = rolePanelMessage.current;
    rolePanelMessage.current = null;
    if (!result.enabled) return result;
    try {
      const { guildId, panels } = await api.rolePanels();
      if (guildId !== me?.guildId) throw new Error('guild_changed');
      // The published panel is repaired as it is, so the only one needs no check against the form.
      const target = rolePanelTarget(panels, panels.length === 1 ? null : chosen);
      if (target.action === 'ambiguous') return { ...result, discordApply: { applied: false, code: 'role_panel_ambiguous' } };
      if (target.action === 'update') await api.repairRolePanel(target.messageId);
      return result;
    } catch {
      return { ...result, discordApply: { applied: false, code: 'role_panel_repair_failed' } };
    }
  }
  async function repairDetail() {
    if (!route.key || localPreviewMode) return;
    if (autosaveRef.current && !(await autosaveRef.current.flush())) return;
    const owner = formOwner;
    repairingDetail.current = true;
    setStatus('saving');
    try {
      const repaired = await api.repairFeature(route.key);
      const result = route.key === 'community.role_panels' ? await repairRolePanel(repaired) : repaired;
      setFeatures((items) =>
        items.map((item) =>
          item.key === route.key
            ? { ...item, enabled: result.enabled, health: result.health, maturity: result.maturity, discordApply: result.discordApply }
            : item,
        ),
      );
      setStatus('ready');
      if (formOwnerRef.current !== owner) return;
      setDetailConfig(result.config);
      setSavedDetailConfig(result.config);
      setDetailEnabled(result.enabled);
      setDetailRevision(result.revision ?? detailRevision);
      autosaveRef.current = null;
      autosaveOwner.current = '';
      setAutosaveState(null);
      setMessage(() => () => (publicationText(result.discordApply) ?? helperText('The publication was repaired and the new revision was created.')));
    } catch (cause) {
      setStatus('error');
      setMessage(() => () => (errorText(cause, helperText('Could not repair the publication.'))));
    } finally {
      repairingDetail.current = false;
    }
  }
  async function latestSubscription<T>(load: () => Promise<{ guildId: string; subscriptions: T[] }>, pick = (rows: T[]): T | undefined => rows[0]): Promise<T | undefined> {
    // Read for this test only: storing it would trigger the effects that copy subscriptions into the form.
    const result = await load();
    if (result.guildId !== me?.guildId) throw new Error('guild_changed');
    return pick(result.subscriptions);
  }
  async function testDetail(visualDemo = false) {
    if (!route.key) return;
    const openSimulation = (key: string) => {
      if (!me?.guildId) return;
      setMessage('');
      const feature = features.find(item => item.key === key);
      setSimulation({ guildId: me.guildId, key,
        get label() { return feature ? localizedFeature(feature).label : helperText('Feature'); },
        config: structuredClone(detailConfig), enabled: detailEnabled, visualDemo: visualDemo === true, names: settingsNames(key) });
    };
    // The visual demonstration is local only; it must never reach the real
    // send-a-test paths below (social feeds post to Discord).
    if (visualDemo) { openSimulation(route.key); return; }
    if (testingRef.current) return; testingRef.current = true; setTesting(true);
    try {
      if (route.key === 'social.youtube') {
        const sourceChannelId = String(detailConfig.sourceChannelId ?? '').trim();
        if (!sourceChannelId) {
          setMessage(() => () => (helperText('Enter the YouTube channel ID first.')));
          return;
        }
        if (localPreviewMode) {
          setMessage(() => () => (helperText('YouTube channel validation is available when the dashboard is connected to the API.')));
          return;
        }
        if (autosaveRef.current && !(await autosaveRef.current.flush())) return;
        const subscription = youtubeSubscriptions[0] ?? await latestSubscription(() => api.youtubeSubscriptions());
        if (!subscription) {
          setMessage(() => () => (helperText('Save the subscription first so the test can be sent to Discord.')));
          return;
        }
        const result = await api.testYoutubeDelivery(subscription.id, {
          sourceChannelId,
          targetChannelId: String(detailConfig.targetChannelId ?? subscription.targetChannelId),
          messageTemplate: String(
            detailConfig.messageTemplate ?? subscription.messageTemplate,
          ),
          mention: String(detailConfig.mention ?? subscription.mention),
          intervalSeconds: Number(
            detailConfig.intervalSeconds ?? subscription.intervalSeconds,
          ),
          enabled: Boolean(detailEnabled),
        });
        setMessage(
          () => () => (result.delivered
            ? helperText('Test message sent to the configured Discord channel. The YouTube cursor was not changed.')
            : helperText('The test was not delivered.')),
        );
        return;
      }
      if (route.key === 'social.rss' || route.key === 'social.podcasts') {
        const feedUrl = String(detailConfig.feedUrl ?? '').trim();
        if (!feedUrl) {
          setMessage(() => () => (helperText('Enter the RSS/Atom feed URL first.')));
          return;
        }
        if (localPreviewMode) {
          setMessage(() => () => (helperText('Feed validation is available when the dashboard is connected to the API.')));
          return;
        }
        if (autosaveRef.current && !(await autosaveRef.current.flush())) return;
        const own = (rows: RssSubscription[]) => rssSubscriptionFor(route.key, rows);
        const subscription = own(rssSubscriptions) ?? await latestSubscription(() => api.rssSubscriptions(), own);
        if (!subscription) {
          setMessage(() => () => (helperText('Save the subscription first so the test can be sent to Discord.')));
          return;
        }
        const result = await api.testRssDelivery(subscription.id, {
          feedUrl,
          targetChannelId: String(detailConfig.targetChannelId ?? subscription.targetChannelId),
          messageTemplate: String(
            detailConfig.messageTemplate ?? subscription.messageTemplate,
          ),
          mention: String(detailConfig.mention ?? subscription.mention),
          intervalSeconds: Number(
            detailConfig.intervalSeconds ?? subscription.intervalSeconds,
          ),
          enabled: Boolean(detailEnabled),
        });
        setMessage(
          () => () => (result.delivered
            ? helperText('Test message sent to the configured Discord channel. The feed cursor was not changed.')
            : helperText('The test was not delivered.')),
        );
        return;
      }
      if (route.key === 'social.twitch') {
        const login = String(detailConfig.sourceLogin ?? '').trim();
        if (!login) {
          setMessage(() => () => (helperText('Enter the Twitch channel name first.')));
          return;
        }
        if (localPreviewMode) {
          setMessage(() => () => (helperText('Twitch channel validation is available when the dashboard is connected to the API.')));
          return;
        }
        if (autosaveRef.current && !(await autosaveRef.current.flush())) return;
        const subscription = twitchSubscriptions[0] ?? await latestSubscription(() => api.twitchSubscriptions());
        if (!subscription) {
          setMessage(() => () => (helperText('Save the subscription first so the test can be sent to Discord.')));
          return;
        }
        const result = await api.testTwitchDelivery(subscription.id, {
          sourceLogin: login,
          targetChannelId: String(detailConfig.targetChannelId ?? subscription.targetChannelId),
          messageTemplate: String(
            detailConfig.messageTemplate ?? subscription.messageTemplate,
          ),
          mention: String(detailConfig.mention ?? subscription.mention),
          enabled: Boolean(detailEnabled),
        });
        setMessage(
          () => () => (result.delivered
            ? helperText('Test message sent to the configured Discord channel. No EventSub event was consumed.')
            : helperText('The test was not delivered.')),
        );
        return;
      }
      openSimulation(route.key);
    } catch (cause) {
      setMessage(
        () => () => (route.key === 'social.rss' || route.key === 'social.podcasts'
          ? errorText(cause, helperText('Could not read this feed. Check the URL and try again.'))
          : route.key === 'social.twitch'
            ? helperText('Could not validate the Twitch channel. Check the name and the server credentials.')
            : route.key === 'social.youtube' ? helperText('Could not send the YouTube test. Check the channel ID and the server credentials.')
            : helperText('Simulation is available when the API is connected.')),
      );
    } finally { testingRef.current = false; setTesting(false); }
  }
  async function applyQuickSetupStep(
    step: QuickSetupStepKey,
    config: FeatureConfig,
    enabled = true,
  ): Promise<'applied' | 'failed' | 'use_existing_channel'> {
    setStatus('saving');
    const guildId = me?.guildId;
    const revisions = { ...quickSetupLoad.revisions };
    const written: string[] = [];
    try {
      const writes: Array<{ key: string; name?: keyof QuickSetupFeatureDefaults; config: FeatureConfig; enabled: boolean }> = [];
      if (step === 'welcome') writes.push({ key: 'support.welcome', config, enabled });
      if (step === 'roles') writes.push({ key: 'community.role_panels', config, enabled });
      if (step === 'moderation') writes.push({ key: 'management.moderation', name: 'moderation', config, enabled });
      if (step === 'protection') {
        const selected = protectionProfileConfigs(config.profile, config.logChannel, { antiSpam: quickSetupDefaults.antiSpam ?? {}, antiRaid: quickSetupDefaults.antiRaid ?? {} });
        writes.push({ key: 'protection.antispam', name: 'antiSpam', config: selected.antispam, enabled });
        writes.push({ key: 'protection.anti_raid', name: 'antiRaid', config: selected.antiRaid, enabled });
      }
      // Only the named writes go through the feature endpoint; welcome and roles are saved by the step call.
      const featureWrites = writes.flatMap((write) => (write.name ? [{ ...write, name: write.name }] : []));
      // Welcome and role-panel publication is handled atomically by the
      // Quick Setup endpoint. Protection/moderation still use the regular
      // feature endpoint because their profile expands into multiple policies
      // and must preserve the existing projections.
      // 1) Feature writes first, each with the revision read when the Quick Setup loaded.
      if (!localPreviewMode && (step === 'protection' || step === 'moderation'))
        for (const write of featureWrites) {
          const saved = await api.saveFeature(write.key, write.enabled, write.config, revisions[write.name]);
          if (saved.guildId !== guildId) throw new Error('guild_changed');
          revisions[write.name] = saved.revision ?? revisions[write.name];
          written.push(write.name);
        }
      const previous = quickSetup ?? defaultQuickSetupState(me?.guildId ?? 'demo');
      const next = localPreviewMode
        ? {
            ...previous,
            revision: previous.revision + 1,
            status: 'in_progress' as const,
            steps: previous.steps.map((item) =>
              item.key === step ? { ...item, status: 'applied' as const } : item,
            ),
          }
        : await api.saveQuickSetupStep(step, {
            status: 'applied',
            config,
            enabled,
            expectedRevision: previous.revision,
          });
      if (!localPreviewMode && next.guildId !== guildId) throw new Error('guild_changed');
      // 2) The step is recorded: update the Quick Setup state now, even if the next round fails.
      const normalized = next.steps.every((item) => item.status !== 'pending')
        ? { ...next, status: 'completed' as const, currentStep: null }
        : next;
      setQuickSetup(normalized);
      if (localPreviewMode)
        localStorage.setItem(`vh_quick_setup_${me?.guildId ?? 'demo'}`, JSON.stringify(normalized));
      setFeatures((items) =>
        items.map((item) =>
          writes.some((write) => write.key === item.key) ? { ...item, enabled } : item,
        ),
      );
      setQuickSetupLoad(current => ({ ...current, revisions: { ...revisions } }));
      setQuickSetupDefaults(current => ({ ...current, ...Object.fromEntries(featureWrites.map(write => [write.name, write.config])) }));
      // 3) The step may have created #vozen-alertas; only then write that channel to both protection features.
      const created = step === 'protection' && !localPreviewMode ? String((next.draft as FeatureConfig | undefined)?.logChannel ?? '').trim() : '';
      let channelWarning = false;
      if (created && created !== String(config.logChannel ?? '').trim()) {
        try {
          for (const write of featureWrites) {
            const channel = write.name === 'antiSpam' ? { logChannel: created } : { alertChannel: created };
            const saved = await api.saveFeature(write.key, write.enabled, { ...write.config, ...channel }, revisions[write.name]);
            if (saved.guildId !== guildId) throw new Error('guild_changed');
            revisions[write.name] = saved.revision ?? revisions[write.name];
          }
        } catch { channelWarning = true; }
        // Keep the revisions of the writes that did go through, even when one failed.
        setQuickSetupLoad(current => ({ ...current, revisions: { ...revisions } }));
      }
      // The step is already saved: a check that fails only means there is no warning to show.
      const raid = localPreviewMode ? undefined : featureWrites.find(write => write.name === 'antiRaid' && write.enabled && write.config.alertOnly === false);
      const nobodyHeld = raid && (await api.featurePreflight(raid.key, raid.config).catch(() => null))?.issues.some(issue => issue.code === NOBODY_HELD);
      setStatus('ready');
      setMessage(
        () => () => (`${channelWarning ? helperText('The step was saved, but the alert channel could not be set. Choose it in each protection feature.') : helperText('{step} applied.', { step: quickStepLabel(quickSetupSteps.find((item) => item.key === step) ?? quickSetupSteps[0]) })}${nobodyHeld ? ` ${errorText(NOBODY_HELD)}` : ''}`),
      );
      return 'applied';
    } catch (cause) {
      // Keep the revisions of the writes that already ran: a retry must not send stale ones.
      setQuickSetupLoad(current => ({ ...current, revisions: { ...revisions } }));
      const code = cause instanceof ApiError ? cause.code : '';
      setStatus('error');
      setMessage(() => () => (code === 'premium_required' ? helperText('Unlock Vozen Premium for this server to configure it.')
        : code === 'quick_setup_manage_channels_required' ? helperText('You need the Manage Channels permission to create a channel here. Choose an existing channel instead.')
        : onlyAntiSpamSaved(written) ? `${helperText('Anti-spam was saved, but anti-raid was not.')} ${errorText(cause, helperText('Try again to finish.'))}`
        : errorText(cause, helperText('Could not apply this step.'))));
      return code === 'quick_setup_manage_channels_required' ? 'use_existing_channel' : 'failed';
    }
  }
  async function skipQuickSetupStep(step: QuickSetupStepKey): Promise<boolean> {
    try {
      const previous = quickSetup ?? defaultQuickSetupState(me?.guildId ?? 'demo');
      const next = localPreviewMode
        ? {
            ...previous,
            revision: previous.revision + 1,
            status: 'in_progress' as const,
            steps: previous.steps.map((item) =>
              item.key === step ? { ...item, status: 'skipped' as const } : item,
            ),
          }
        : await api.saveQuickSetupStep(step, {
            status: 'skipped',
            expectedRevision: previous.revision,
          });
      setQuickSetup(next);
      if (localPreviewMode)
        localStorage.setItem(`vh_quick_setup_${me?.guildId ?? 'demo'}`, JSON.stringify(next));
      return true;
    } catch (cause) {
      setMessage(() => () => (errorText(cause, helperText('Could not skip this step.'))));
      return false;
    }
  }
  async function dismissQuickSetup() {
    if (quickSetup) quickSetupIntroShown.current.add(quickSetup.guildId);
    try {
      const next = localPreviewMode
        ? {
            ...(quickSetup ?? defaultQuickSetupState(me?.guildId ?? 'demo')),
            status: 'dismissed' as const,
          }
        : await api.dismissQuickSetup();
      setQuickSetup(next);
      if (localPreviewMode)
        localStorage.setItem(`vh_quick_setup_${me?.guildId ?? 'demo'}`, JSON.stringify(next));
    } catch {
      // The setup can be opened again later, so leaving works even when the choice was not saved.
    }
    setMessage(() => () => (helperText('Guided setup remains available in the sidebar.')));
    // A slow answer must not pull back somebody who already opened another page.
    if (parseRoute(panelRoute()).page === 'quick-setup') navigate('#/');
  }
  if (status === 'loading') return <WorkspaceSkeleton picker={!me || route.page === 'servers'} />;
  if (workspaceError && !me)
    return (
      <div className="workspace-standalone workspace-app workspace-standalone--helper">
        <EcosystemTopbar />
        <main className="workspace-standalone__content" role="alert">
          <h1>{helperText('Unable to load your servers')}</h1>
          <p>{helperText('Check your connection and try again.')}</p>
          <button type="button" className="button primary" onClick={() => {
            setWorkspaceError(false);
            setMe(null);
            setGuilds([]);
            setMessage('');
            setStatus('loading');
            setWorkspaceAttempt(value => value + 1);
          }}>{helperText('Try again')}</button>
        </main>
      </div>
    );
  if ((status === 'auth' || status === 'error') && !me)
    return <AuthScreen />;
  if (status === 'no_servers') return <ServerPicker guilds={[]} onSelect={() => undefined} />;
  if (route.page === 'servers')
    return (
      <ServerPicker
        guilds={guilds}
        selectedGuildId={me?.guildId}
        error={switchError && localizedMessage(switchError)}
        onSelect={(guildId) => void switchGuild(guildId, '#/')}
      />
    );
  // Only what this page shows: a missing plan does not matter outside the overview.
  const missingHere = missingData.filter(part => part === 'features' || (part === 'rankCard' ? route.key === 'community.levels' : route.page === 'overview'));
  const title =
    route.page === 'detail'
      ? (currentFeature ? localizedFeature(currentFeature).label : helperText('Configuration'))
      : helperPageLabel(
          route.page,
          pages.find((item) => item.id === route.page)?.label ?? 'Dashboard',
        );
  const subtitle =
    route.page === 'overview'
      ? helperText('The essentials to get your server ready.')
      : route.page === 'quick-setup'
        ? helperText('Set up the essentials in short steps, with the review before publishing.')
        : route.page === 'features'
          ? helperText('Choose the topic to open its full configuration.')
          : route.page === 'activity'
            ? helperText('See what happened and stay in control.')
            : route.page === 'rank-card'
              ? helperText('Create the level card with your server identity.')
              : helperText('All settings for this server.');
  return (
    <div className="workspace-app workspace-app--helper">
      <EcosystemTopbar />
      <div className="shell panel-shell workspace-shell workspace-shell--helper">
      <aside className={`sidebar panel-sidebar workspace-sidebar${sectionsOpen ? ' settings-sections-open' : ''}`}>
        <div className="logo panel-logo workspace-sidebar__product">
          <img
            className="workspace-sidebar__product-mark workspace-sidebar__product-mark--avatar"
            src="/assets/settings-helper.png"
            width={44}
            height={44}
            alt=""
            decoding="async"
          />
          <div>
            <select className="settings-product-switch" aria-label={helperText('Product')} value="helper" onChange={event => { const target=event.target.value==='tts'?'/dashboard':'/account/?music=1'; void (async()=>{if(autosaveRef.current && !(await autosaveRef.current.flush())){blockedNavigation.current=()=>window.location.assign(target);return;}window.location.assign(target);})(); }}><option value="tts">Vozen TTS</option><option value="music">Vozen Music</option><option value="helper">Vozen Helper</option></select>
            <small>{helperText('SERVER TOOLKIT')}</small>
          </div>
        </div>
        <div className="workspace panel-workspace workspace-sidebar__section">
            <small className="workspace-sidebar__label">{helperText('Current server')}</small>
            <div className="workspace-server-picker">
              {currentGuild && (
                <span className="workspace-server-avatar" aria-hidden="true">
                  <HelperGuildAvatar key={currentGuild.id} guild={currentGuild} compact />
                </span>
              )}
              <select
                aria-label={helperText('Current server')}
                title={currentGuild?.name}
                value={currentGuild?.id ?? ''}
                disabled={status === 'saving'}
                onChange={(event) => {
                  if (event.target.value === '__choose_server__') navigate('#/servers');
                  else void switchGuild(event.target.value);
                }}
              >
                <button type="button">{createElement('selectedcontent')}</button>
                {guilds.map((guild) => (
                  <option value={guild.id} key={guild.id}>
                    <HelperGuildAvatar guild={guild} compact />
                    <span className="helper-server-option-name">{guild.name}</span>
                  </option>
                ))}
                <option value="__choose_server__">{helperText('← Choose another server').replace(/^←\s*/, '')}</option>
              </select>
            </div>
          <a
            className="helper-sidebar-add"
            href={HELPER_INVITE_HREF}
          >
            <span aria-hidden="true">+</span>
            {helperText('Add a server')}
          </a>
          <p className="workspace-sidebar__hint">{helperText('Changes are isolated to this server.')}</p>
        </div>
        <nav className="panel-nav workspace-sidebar__nav" aria-label={helperText('Main navigation')}>
          {pages.map((item) => {
            const active = route.page === item.id || (item.id === 'features' && route.page === 'detail');
            return <button key={item.id} type="button" data-helper-view={item.id}
              className={active ? 'nav active' : 'nav'} aria-current={active ? 'page' : undefined}
              onClick={() => navigate(item.id === 'overview' ? '#/' : `#/${item.id}`)}>
              <span className="workspace-sidebar__nav-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d={item.icon} /></svg>
              </span>
              <b>{helperPageLabel(item.id, item.label)}</b>
            </button>;
          })}
          <button ref={sectionsTrigger} type="button" className="settings-sections-button" aria-expanded={sectionsOpen} aria-label={helperText('Sections')} onClick={()=>setSectionsOpen(!sectionsOpen)}>{helperText('Sections')} ▾</button>
        </nav>
        <div className="workspace-sidebar__footer">
          <a className="panel-account-link workspace-exit" href="/account/">
            {helperText('← Exit to account')}
          </a>
          <div className="runtime workspace-sync">
            {localPreviewMode ? helperText('Local preview') : helperText('Synced with Rust')}
          </div>
        </div>
      </aside>
      <main className="main panel-main workspace-main" aria-labelledby="route-heading">
        {route.page !== 'overview' && (
          <header className="panel-header">
            <div>
              <small className="eyebrow">{currentGuild?.name ?? helperText('WORKSPACE')} · HELPER</small>
              <h1 id="route-heading" data-route-heading tabIndex={-1}
                className={isProtectionDetail ? 'antispam-title' : undefined}>
                {title}
              </h1>
              {route.page !== 'activity' && route.page !== 'bot-profile' && !isProtectionDetail && currentFeature?.key !== 'community.achievements' && <p className="subtitle">{subtitle}</p>}
            </div>
            {route.page !== 'activity' && route.page !== 'bot-profile' && <div className="header-state" role="status" aria-live="polite">
              <span className="status-dot" />{' '}
              {autosaveState === 'saving'
                ? helperText('Saving…')
                : autosaveState === 'error'
                ? (helperText('Changes not saved'))
                : route.page === 'detail' && detailError
                ? helperText('Could not load this configuration')
                : route.page === 'detail' && detailLoading
                ? helperText('Loading configuration…')
                : guildContextLoading
                ? helperText('Loading Discord channels and roles…')
                : guildContextError || guildContext?.stale
                ? helperText('Discord resources unavailable')
                : autosaveState === 'saved'
                ? (helperText('Saved automatically'))
                : dirty
                ? helperText('Unpublished draft')
                : localPreviewMode
                  ? helperText('Demo mode')
                  : helperText('Fully synced')}
            </div>}
          </header>
        )}
        {message && (
          <div className="toast panel-toast" role="status">
            {localizedMessage(message)}
            <button type="button" aria-label={helperText('Close')} onClick={() => setMessage('')}>
              ×
            </button>
          </div>
        )}
        {autosaveState === 'error' && (
          <div className="card resource-status" role="alert" ref={saveErrorCard} tabIndex={-1}>
            <span>{helperText('Could not save. Your changes are still in this form.')}</span>
            {saveFailure === 'auth' && <a className="secondary" href="/account/" target="_blank" rel="noopener" onClick={() => setSignInOpened(true)}>{helperText('Sign in again')}</a>}
            {(saveFailure === 'transient' || saveFailure === 'other' || (saveFailure === 'auth' && signInOpened)) && <button type="button" className="secondary" onClick={() => void retrySave()}>{helperText('Try again')}</button>}
            {saveFailure === 'conflict' && <button type="button" className="secondary" onClick={() => dropDraft(false)}>{helperText('Reload latest settings')}</button>}
            {saveFailure === 'server'
              ? <button type="button" className="secondary" onClick={() => { autosaveRef.current?.discard(); window.location.reload(); }}>{helperText('Reload page')}</button>
              : <button type="button" className="secondary" onClick={() => dropDraft(true)}>{helperText('Discard my changes')}</button>}
          </div>
        )}
        {me && missingHere.length > 0 && (
          <div className="card resource-status" role="status">
            <span>{missingHere.includes('features')
              ? helperText('Feature state is unavailable until the Rust API reconnects.')
              : helperText('Some information about this server could not be loaded.')}</span>
            <button className="secondary" type="button" onClick={() => void loadServerData(me.guildId, missingData)}>{helperText('Try again')}</button>
          </div>
        )}
        {!localPreviewMode && needsGuildContext &&
          (guildContextLoading ? !isProtectionDetail : guildContextError || guildContext?.stale) && (
          <div className="card resource-status" role="status">
            <span>
            {guildContextLoading
              ? helperText('Loading Discord channels and roles…')
              : guildContextError
              ? helperText('Could not load Discord channels and roles. Try again without leaving this page.')
              : helperText('Discord context must be refreshed before publishing changes.')}{' '}
            {!guildContextLoading && !guildContextError && (guildContext?.bot?.reason === 'discord_bot_member_unavailable'
              ? helperText('Could not verify the Helper role and permissions.')
              : helperText(guildContext?.message ?? 'Selectors remain available, but preflight is blocked.'))}
            </span>
            {!guildContextLoading && (
              <button className="secondary" type="button" onClick={() => setGuildContextRetry((value) => value + 1)}>
                {helperText('Reload channels and roles')}
              </button>
            )}
          </div>
        )}
        {route.page === 'overview' && (
          <Overview
            key={me?.guildId}
            features={features}
            activeModules={featuresKnown ? features.filter(feature => feature.enabled && feature.available !== false).length : undefined}
            totalCases={stats?.totalCases}
            plan={quota ? quotaPlanLabel(quota.plan) : missingData.includes('quotas') ? overviewText('Unavailable') : '—'}
            guildId={localPreviewMode ? undefined : me?.guildId}
            guildIcon={currentGuild?.iconUrl}
            guildName={currentGuild?.name ?? helperText('your server')}
            onOpen={navigate}
          />
        )}
        {route.page === 'quick-setup' && (quickSetup ? (
          <QuickSetup
            state={quickSetup}
            context={guildContext}
            featureDefaults={quickSetupDefaults}
            localCompatibilityDefaults={localPreviewMode}
            defaultsLoad={quickSetupLoad}
            onRetryDefaults={() => setQuickSetupRetry(value => value + 1)}
            rolesPremiumLocked={roleStepLocked(features)}
            rolesPlanUnknown={planUnknown(features.find(item => item.key === 'community.role_panels'))}
            onRecheckPlan={recheckPlan}
            premiumOffer={features.length > 0 && !rankCardUnlocked(features) && !features.some(planUnknown)}
            onApply={applyQuickSetupStep}
            onSkip={skipQuickSetupStep}
            onDismiss={dismissQuickSetup}
            onOpen={navigate}
          />
        ) : quickSetupError ? (
          <section className="card" role="alert"><h2>{helperText('Could not load the guided setup')}</h2><p>{helperText('Your settings have not been changed. Check your connection and try again.')}</p><button type="button" className="button primary" onClick={() => setQuickSetupRetry(value => value + 1)}>{helperText('Try again')}</button></section>
        ) : (
          <div className="loading-card card"><div className="loader" /><span>{helperText('Loading configuration…')}</span></div>
        ))}
        {route.page === 'features' && (
          <FeatureCatalogue
            features={filteredFeatures}
            catalogue={features}
            premiumAction={premiumAction}
            onTurnOff={turnOffLockedFeature}
            onRecheckPlan={recheckPlan}
            filter={filter}
            setFilter={value=>{const url=new URL(location.href);url.searchParams.set('category',value);history.replaceState(history.state,'',url);setFilter(value);}}
            search={search}
            setSearch={setSearch}
            onOpen={(key) =>
              navigate(
                key === 'studio.rank_card' ? '#/rank-card' : `#/config/${encodeURIComponent(key)}`,
              )
            }
          />
        )}
        {route.page === 'activity' && <ActivityFeed key={me?.guildId} guildId={me?.guildId || ''} preview={localPreviewMode} />}
        {route.page === 'bot-profile' && me && <BotProfile key={me.guildId} guildId={me.guildId} preview={localPreviewMode} />}
        {route.page === 'detail' &&
          (detailLoading ? isProtectionDetail ? <ProtectionSettingsSkeleton
            raid={route.key === 'protection.anti_raid'} join={route.key === 'protection.join_gate'}
            moderation={route.key === 'management.moderation'} audit={route.key === 'management.audit'} /> : (
            <div className="loading-card card">
              <div className="loader" />
              <span>{helperText('Loading configuration…')}</span>
            </div>
          ) : detailError ? (
            <section className="card" role="alert">
              <h2>{helperText('Could not load this configuration')}</h2>
              <p>{helperText('Your settings have not been changed. Check your connection and try again.')}</p>
              <button type="button" className="button primary" onClick={() => setDetailRetry(value => value + 1)}>{helperText('Retry configuration')}</button>
            </section>
          ) : (
            <FeatureDetail
              key={`${me?.guildId}:${route.key}`}
              feature={currentFeature}
              schema={detailSchema}
              context={guildContext}
              config={detailConfig}
              enabled={detailEnabled}
              revision={detailRevision}
              onEnabled={enabled => editSettings({ enabled })}
              onChange={editField}
              onFlush={() => void flushDetail()}
              onRolePanel={chooseRolePanel}
              onRolePanelReplaced={replaceRolePanel}
              onRepair={() => void repairDetail()}
              onTest={visualDemo => void testDetail(visualDemo)}
              testing={testing}
              onRestore={detailDefaults ? () => {
                const prompt = isProtectionDetail ? protectionRestorePrompt() : helperText('Restore default settings for this feature?');
                if (window.confirm(prompt)) editSettings({ config: { ...detailDefaults } });
              } : undefined}
              templates={studioTemplates}
              onTemplatesChange={setStudioTemplates}
              providerHealth={providerHealth}
              saving={status === 'saving'}
              onBack={() => navigate('#/features')}
              premiumAction={premiumAction}
              onTurnOff={turnOffLockedFeature}
              onRecheckPlan={recheckPlan}
              bannerPremium={features.some(item => item.key === 'studio.rank_card' && item.premium_unlocked)}
              bannerPlanUnknown={planUnknown(features.find(item => item.key === 'studio.rank_card'))}
              premiumGuildId={me?.guildId ?? ''}
              premiumGuildName={currentGuild?.name ?? ''}
              onPremiumActivated={refreshPremiumFeatures}
              bannerEditor={rankLoadFailed ? <p className="tip feature-requirement" role="alert">{helperText('Could not load the level card. Reload the page before changing the card.')}</p> : <RankCardEditor config={rankConfig} patch={next => editSettings({ rank: { ...detailDraftRef.current.rank, ...next } }, 400)} onReset={() => editSettings({ rank: defaultRankCard })} />}
            />
          ))}
      </main>
      {simulation && route.page === 'detail' && route.key === simulation.key && me?.guildId === simulation.guildId && (
        <FeatureSimulation draft={simulation} onClose={() => setSimulation(null)} />
      )}
      </div>
    </div>
  );
}

function QuickSetup({
  state,
  context,
  featureDefaults,
  localCompatibilityDefaults,
  defaultsLoad,
  onRetryDefaults,
  rolesPremiumLocked,
  rolesPlanUnknown,
  onRecheckPlan,
  premiumOffer,
  onApply,
  onSkip,
  onDismiss,
  onOpen,
}: {
  state: QuickSetupState;
  context: GuildContext | null;
  featureDefaults: QuickSetupFeatureDefaults;
  localCompatibilityDefaults: boolean;
  defaultsLoad: { loading: boolean; failed: readonly string[] };
  onRetryDefaults: () => void;
  rolesPremiumLocked: boolean;
  rolesPlanUnknown: boolean;
  onRecheckPlan: () => Promise<void>;
  premiumOffer: boolean;
  onApply: (step: QuickSetupStepKey, config: FeatureConfig, enabled?: boolean) => Promise<'applied' | 'failed' | 'use_existing_channel'>;
  onSkip: (step: QuickSetupStepKey) => Promise<boolean>;
  onDismiss: () => Promise<void>;
  onOpen: (path: string) => void;
}) {
  const [started, setStarted] = useState(
    state.status === 'in_progress' || state.status === 'completed',
  );
  const [index, setIndex] = useState(
    Math.max(
      0,
      quickSetupSteps.findIndex((item) => item.key === state.currentStep),
    ),
  );
  const [applying, setApplying] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [patches, setPatches] = useState<Partial<Record<QuickSetupStepKey, FeatureConfig>>>({});
  // Defaults arriving later must not erase what the user already typed.
  const draft = useMemo(() => withDraftPatches(quickSetupDraft(featureDefaults, localCompatibilityDefaults), patches), [featureDefaults, localCompatibilityDefaults, patches]);
  useEffect(() => {
    setStarted(state.status === 'in_progress' || state.status === 'completed');
    const next = quickSetupSteps.findIndex((item) => item.key === state.currentStep);
    if (next >= 0) setIndex(next);
  }, [state.status, state.currentStep]);
  const current = quickSetupSteps[index] ?? quickSetupSteps[0];
  const defaultsStatus = stepDefaultsStatus(current.key, defaultsLoad);
  const completed =
    state.status === 'completed' || state.steps.every((item) => item.status !== 'pending');
  const anyApplied = state.steps.some((item) => item.status === 'applied');
  const patch = (key: string, value: unknown) =>
    setPatches((previous) => ({ ...previous, [current.key]: { ...previous[current.key], [key]: value } }));
  const applyBlocked = applying || defaultsStatus !== 'ready' || (current.key === 'roles' && rolesPremiumLocked);
  const apply = async () => {
    setApplying(true);
    const result = await onApply(
      current.key,
      draft[current.key],
      current.key !== 'welcome' || draft[current.key].mode !== 'off',
    );
    setApplying(false);
    // Without Manage Channels the step can still use a channel that already exists.
    if (result === 'use_existing_channel') setPatches((previous) => ({ ...previous, [current.key]: { ...previous[current.key], createChannel: false } }));
    if (result === 'applied' && index < quickSetupSteps.length - 1) setIndex((value) => value + 1);
  };
  const skip = async () => {
    setApplying(true);
    const ok = await onSkip(current.key);
    setApplying(false);
    if (ok && index < quickSetupSteps.length - 1) setIndex((value) => value + 1);
  };
  const dismiss = async () => {
    setDismissing(true);
    await onDismiss();
    setDismissing(false);
  };
  if (!started && !completed)
    return (
      <section className="quick-setup-page">
        <div className="quick-setup-hero card">
          <div className="quick-setup-mark">✧</div>
          <small className="eyebrow">{helperText('GUIDED SETUP · 2–4 MIN')}</small>
          <h2>{helperText('Get the essentials running.')}</h2>
          <p>
            {helperText('Choose the basics for your server. Vozen shows each change before applying it and saves your progress for this server.')}
          </p>
          <div className="quick-setup-meta">
            <span>
              {helperText('server')}: <b>{context?.name ?? state.guildId}</b>
            </span>
            <span>
              {context?.capabilities.permissionPreflight
                ? helperText('Permissions verified')
                : helperText('Permission check pending')}
            </span>
          </div>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => void dismiss()} disabled={dismissing}>
              {helperText('Not now')}
            </button>
            <button type="button" className="primary" onClick={() => setStarted(true)}>
              {helperText('Prepare server')} <span>→</span>
            </button>
          </div>
        </div>
      </section>
    );
  if (completed)
    return (
      <section className="quick-setup-page">
        <div className="quick-setup-complete card">
          <span className="success-mark">{anyApplied ? '✓' : '–'}</span>
          {anyApplied && <small className="eyebrow">{helperText('SERVER READY')}</small>}
          <h2>{anyApplied ? helperText('You’re all set.') : helperText('Setup skipped.')}</h2>
          <p>
            {anyApplied
              ? helperText('Your Quick Setup choices were saved. You can return here whenever you want to review the essentials.')
              : helperText('You can configure each area from here.')}
          </p>
          <div className="setup-summary">
            {state.steps.map((step) => (
              <div key={step.key}>
                <span className={step.status === 'applied' ? 'summary-icon done' : 'summary-icon'}>
                  {step.status === 'applied' ? '✓' : '–'}
                </span>
                <div>
                  <b>
                    {(() => {
                      const item = quickSetupSteps.find((candidate) => candidate.key === step.key);
                      if (!item) return step.key;
                      const route = `#/config/${item.feature}`;
                      return (
                        <a
                          className="link-button"
                          href={panelPath(route) ?? route}
                          onClick={(event) => {
                            if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                            event.preventDefault();
                            onOpen(route);
                          }}
                        >
                          {quickStepLabel(item)}
                        </a>
                      );
                    })()}
                  </b>
                  <small>
                    {step.status === 'applied'
                      ? helperText('Applied to server')
                      : helperText('Skipped in this session')}
                  </small>
                </div>
              </div>
            ))}
          </div>
          {premiumOffer && <div className="premium-panel">
            <small className="eyebrow">{helperText('GO FURTHER')}</small>
            <h3>{helperText('Premium features for the next step')}</h3>
            <div className="premium-grid">
              <PremiumCard
                icon="↗"
                title={helperText('Custom XP cards')}
                text={helperText('Create the level card with your server identity.')}
              />
              <PremiumCard
                icon="□"
                title={helperText('Tickets advanced')}
                text={helperText('Up to 10 ticket panels.')}
              />
              <PremiumCard
                icon="⌁"
                title={helperText('Automations')}
                text={helperText('Up to 25 automations.')}
              />
            </div>
            <button type="button" className="secondary" onClick={() => onOpen('#/features')}>
              {helperText('View all features')}
            </button>
          </div>}
        </div>
      </section>
    );
  const currentConfig = draft[current.key];
  const channels = (context?.channels ?? []).filter((channel) => channel.type !== 'category');
  const roles = context?.roles ?? [];
  const resourceName =
    current.key === 'welcome'
      ? '#welcome'
      : current.key === 'roles'
        ? '#choose-roles'
        : '#vozen-alerts';
  return (
    <section className="quick-setup-page">
      <div className="quick-setup-head">
        <div>
          <small className="eyebrow">
            {helperText('STEP {n}', { n: index + 1 })} · {index + 1} / {quickSetupSteps.length}
          </small>
          <h2>{helperText('Configure the essentials for your server.')}</h2>
          <p>{helperText('We apply one step at a time. Going back does not undo published changes.')}</p>
        </div>
          <button type="button" className="link-button" onClick={() => void dismiss()} disabled={dismissing}>
          {helperText('Exit for now')}
        </button>
      </div>
      <div className="setup-progress" aria-label={helperText('Setup progress')}>
        {quickSetupSteps.map((step, stepIndex) => (
          <button
            key={step.key}
            type="button"
            className={
              stepIndex === index
                ? 'progress-step active'
                : state.steps.find((item) => item.key === step.key)?.status === 'applied'
                  ? 'progress-step done'
                  : 'progress-step'
            }
            onClick={() => stepIndex <= index && setIndex(stepIndex)}
          >
            <span>
              {state.steps.find((item) => item.key === step.key)?.status === 'applied'
                ? '✓'
                : stepIndex + 1}
            </span>
            <b>{quickStepLabel(step)}</b>
          </button>
        ))}
      </div>
      <div className="quick-setup-layout">
        <div className="quick-setup-form card">
          <small className="eyebrow">{helperText('STEP {n}', { n: index + 1 })}</small>
          <h3>{quickStepLabel(current)}</h3>
          <p className="setup-description">{quickStepDescription(current)}</p>
          {current.key === 'roles' && rolesPlanUnknown && (
            <><p className="tip" role="status">{errorText(PLAN_UNAVAILABLE)}</p><RetryPlan onRetry={onRecheckPlan} /></>
          )}
          {current.key === 'roles' && rolesPremiumLocked && !rolesPlanUnknown && (
            <p className="tip detail-premium-lock__message"><span aria-hidden="true">🔒</span>{' '}{helperText('Unlock Vozen Premium for this server to configure it.')}{' '}<a className="link-button" href="/premium#plans">{helperText('View Premium')}</a></p>
          )}
          {current.key === 'welcome' && (
            <>
              <div className="choice-grid">
                <Choice
                  selected={currentConfig.mode === 'recommended'}
                  title={helperText('Recommended message')}
                  text={helperText('A short, clear welcome that is ready to use.')}
                  onClick={() => patch('mode', 'recommended')}
                />
                <Choice
                  selected={currentConfig.mode === 'custom'}
                  title={helperText('Custom message')}
                  text={helperText('Write your message and choose the options.')}
                  onClick={() => patch('mode', 'custom')}
                />
                <Choice
                  selected={currentConfig.mode === 'off'}
                  title={helperText('Disable')}
                  text={helperText('Do not publish join messages.')}
                  onClick={() => patch('mode', 'off')}
                />
              </div>
              {currentConfig.mode !== 'off' && (
                <>
                  <SelectField
                    label={helperText('join channel')}
                    value={String(currentConfig.channel ?? '')}
                    options={channels}
                    placeholder={helperText('Choose a channel')}
                    onChange={(value) => patch('channel', value)}
                  />
                  <label className="field toggle-field">
                    <span>
                      <b>{helperText('Create #welcome if it does not exist')}</b>
                      <small>{helperText('Vozen shows the creation in the summary before you confirm.')}</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(currentConfig.createChannel)}
                      onChange={(event) => patch('createChannel', event.target.checked)}
                    />
                  </label>
                  <label className="field">
                    <span>
                      <b>{helperText('Public message')}</b>
                      <small>
                        {helperText('Use {member} and {server}.')}
                      </small>
                    </span>
                    <textarea
                      rows={3}
                      value={String(currentConfig.message ?? '')}
                      onChange={(event) => patch('message', event.target.value)}
                    />
                  </label>
                </>
              )}
            </>
          )}
          {current.key === 'roles' && (
            <>
              <div className="template-row">
                <b>{helperText('Choose a starting point')}</b>
                <div>
                  {([
                    ['notifications', helperText('Notifications')],
                    ['interests', helperText('Interests')],
                    ['languages', helperText('Languages')],
                  ] as Array<[RoleStartingPoint, string]>).map(([id, label]) => (
                    <button
                      type="button"
                      key={id}
                      className={currentConfig.template === id ? 'template selected' : 'template'}
                      onClick={() => {
                        patch('template', id);
                        patch('roleNames', startingPointRoleNames(id, String(currentConfig.roleNames ?? '')));
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <SelectField
                label={helperText('panel channel')}
                value={String(currentConfig.channel ?? '')}
                options={channels}
                placeholder={helperText('Choose a channel')}
                onChange={(value) => patch('channel', value)}
              />
              <label className="field toggle-field">
                <span>
                  <b>{helperText('Create #choose-roles if it does not exist')}</b>
                  <small>{helperText('Roles have no administrative permissions.')}</small>
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(currentConfig.createChannel)}
                  onChange={(event) => patch('createChannel', event.target.checked)}
                />
              </label>
              <label className="field">
                <span>
                  <b>{helperText('Role names')}</b>
                  <small>{helperText('Separate multiple values with commas.')}</small>
                </span>
                <input
                  value={String(currentConfig.roleNames ?? '')}
                  onChange={(event) => patch('roleNames', event.target.value)}
                />
              </label>
            </>
          )}
          {current.key === 'moderation' && (
            <>
              <label className="field toggle-field">
                <span>
                  <b>{helperText('Require a reason for actions')}</b>
                  <small>{helperText('Help your team keep the audit trail clear and consistent.')}</small>
                </span>
                <input
                  type="checkbox"
                  checked={currentConfig.requireReason !== false}
                  onChange={(event) => patch('requireReason', event.target.checked)}
                />
              </label>
              <label className="field">
                <span>
                  <b>{helperText('Cleanup limit per action')}</b>
                  <small>{helperText('Protects against accidental purges and respects Discord limits.')}</small>
                </span>
                <NumberInput
                  min={1}
                  max={100}
                  value={Number(currentConfig.maxPurge ?? 100)}
                  onValue={(value) => patch('maxPurge', value)}
                />
              </label>
              <div className="notice">
                {helperText('Audit rules and the log channel are configured under Audit & Permissions to avoid duplicate settings.')}
              </div>
            </>
          )}
          {current.key === 'protection' && (
            <>
              <div className="choice-grid">
                <Choice
                  selected={currentConfig.profile === 'monitor'}
                  title={helperText('Monitor')}
                  text={helperText('Alert the team without punishing members.')}
                  onClick={() => patch('profile', 'monitor')}
                />
                <Choice
                  selected={currentConfig.profile === 'balanced'}
                  title={helperText('Balanced')}
                  text={helperText('Recommended for most servers.')}
                  onClick={() => patch('profile', 'balanced')}
                />
                <Choice
                  selected={currentConfig.profile === 'strict'}
                  title={helperText('Hardened')}
                  text={helperText('Tighter limits for larger communities.')}
                  onClick={() => patch('profile', 'strict')}
                />
              </div>
              <SelectField
                label={helperText('alert channel')}
                value={String(currentConfig.logChannel ?? '')}
                options={channels}
                placeholder={helperText('Choose a channel')}
                onChange={(value) => patch('logChannel', value)}
              />
              <label className="field toggle-field">
                <span>
                  <b>{helperText('Create #vozen-alerts if it does not exist')}</b>
                  <small>{helperText('The name is only a suggestion; review it before applying.')}</small>
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(currentConfig.createChannel)}
                  onChange={(event) => patch('createChannel', event.target.checked)}
                />
              </label>
              <div className="notice">
                {helperText('The profile changes anti-spam and anti-raid with transparent, reversible values.')}
              </div>
            </>
          )}
        </div>
        <aside className="quick-setup-aside card">
          <small className="eyebrow">{helperText('BEFORE APPLYING')}</small>
          <h3>{helperText('Preview')}</h3>
          <div className="discord-preview">
            <span className="preview-avatar">✦</span>
            <div>
              <b>
                {current.key === 'roles'
                  ? helperText('Dashboard of choices')
                  : current.key === 'protection'
                    ? helperText('Protection of the server')
                    : current.key === 'moderation'
                      ? helperText('Moderation record')
                      : helperText('Welcome to the server')}
              </b>
              <p>
                {current.key === 'roles'
                  ? helperText('Choose the options that fit your community.')
                  : current.key === 'protection'
                    ? helperText('Profile {profile} · reversible actions.', {
                        profile: String(currentConfig.profile ?? 'balanced'),
                      })
                    : current.key === 'moderation'
                      ? helperText('The team actions remain logged.')
                      : String(currentConfig.message ?? helperText('Your community starts here.'))}
              </p>
            </div>
          </div>
          {Boolean(currentConfig.createChannel) && current.key !== 'protection' && (
            <div className="resource-preview">
              <span>+</span>
              <div>
                <b>{helperText('Create {resource}', { resource: resourceName })}</b>
                <small>{helperText('It will be confirmed before publishing.')}</small>
              </div>
            </div>
          )}
          {roles.length > 0 && current.key === 'roles' && (
            <small className="muted-note">
              {helperText('{n} roles available to reuse.', { n: roles.length })}
            </small>
          )}
          {defaultsStatus === 'loading' && <small className="muted-note" role="status">{helperText('Loading the current settings…')}</small>}
          {defaultsStatus === 'error' && !(current.key === 'roles' && rolesPlanUnknown) && <p className="tip feature-requirement" role="alert">{helperText('Could not load the current settings. Nothing was changed.')} <button type="button" className="link-button" onClick={onRetryDefaults}>{helperText('Try again')}</button></p>}
          <div className="sticky-actions">
            <button type="button" className="secondary" onClick={() => void skip()} disabled={applying}>
              {helperText('skip')}
            </button>
            <button type="button" className="primary" onClick={() => void apply()} disabled={applyBlocked}>
              {applying
                ? helperText('Applying…')
                : helperText('Confirm and apply')}
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}

function Choice({
  selected,
  title,
  text,
  onClick,
}: {
  selected: boolean;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={selected ? 'setup-choice selected' : 'setup-choice'}
      onClick={onClick}
    >
      <span className="choice-dot" />
      <div>
        <b>{title}</b>
        <small>{text}</small>
      </div>
    </button>
  );
}
function SelectField({
  label,
  value,
  options,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ id: string; name: string }>;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>
        <b>{label}</b>
        <small>
          {options.length
            ? helperText('Select an existing resource.')
            : helperText('Discord resource data is not available yet.')}
        </small>
      </span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option value={option.id} key={option.id}>
            #{option.name}
          </option>
        ))}
      </select>
    </label>
  );
}
function PremiumCard({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <article className="premium-card">
      <span>{icon}</span>
      <b>{title}</b>
      <p>{text}</p>
      <small>{helperText('Premium')}</small>
    </article>
  );
}

function helperGuildInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part.charAt(0)).join('').toUpperCase() || '?';
}

function HelperGuildAvatar({ guild, compact = false }: { guild: Guild; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  const iconUrl = typeof guild.iconUrl === 'string' && guild.iconUrl ? guild.iconUrl : null;

  if (!iconUrl || failed) {
    const initials = helperGuildInitials(guild.name);
    if (compact) return <span className="server-option-icon" aria-hidden="true" data-initials={initials} />;
    return (
      <span className="dash-server__ph" aria-hidden="true">
        {initials}
      </span>
    );
  }

  return (
    <img
      className={compact ? 'server-option-icon' : 'dash-server__img'}
      src={iconUrl}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

export function ServerPicker({
  guilds,
  selectedGuildId,
  error,
  onSelect,
}: {
  guilds: Guild[];
  selectedGuildId?: string;
  error?: string;
  onSelect: (guildId: string) => void;
}) {
  const manageableGuilds = guilds.filter((guild) => guild.canManage);
  return (
    <div className="workspace-standalone workspace-app workspace-standalone--helper workspace-standalone--helper-picker">
      <EcosystemTopbar />
      <main id="vp-picker" className="helper-server-picker workspace-standalone__content vozen-server-picker" aria-labelledby="server-picker-title">
        <div className="vp-intro">
          <div><p className="vp-product"><img src="/assets/settings-helper.png" alt="" />Vozen Helper</p>
            <h1 className="vp-title" id="server-picker-title" data-route-heading tabIndex={-1}>{helperText('Your servers')}<span>.</span></h1>
          </div>
          <div className="vp-symbol" aria-hidden="true"><img src="/favicon.svg" alt="" /><span /><span /></div>
        </div>
        <section>
          <p className="vp-sr">
            {helperText("Servers where you're an admin and Vozen Helper is added")}
          </p>
          {error && <p className="card resource-status" role="alert">{error}</p>}
          {manageableGuilds.length ? (
            <div className="dash-picker__list vp-list">
              {manageableGuilds.map((guild) => (
                <button
                  className={`dash-server vp-server${guild.id === selectedGuildId ? ' is-current' : ''}`}
                  key={guild.id}
                  type="button"
                  onClick={() => onSelect(guild.id)}
                >
                  <HelperGuildAvatar guild={guild} />
                  <span className="dash-server__name vp-name">{guild.name}</span>
                  <span className="dash-server__arrow vp-arrow" aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          ) : (
            <section className="helper-server-picker__empty" aria-live="polite">
              <h2>{helperText('Helper is not in any server you manage yet')}</h2>
              <p>{helperText('Add Helper to a server, then open its settings here.')}</p>
              <a href="/account/">{helperText('Return to account')}</a>
            </section>
          )}
            <a className="vp-add" href={HELPER_INVITE_HREF}>
              {helperText('Add a server')}
            </a>
        </section>
      </main>
    </div>
  );
}

function AuthScreen() {
  useEffect(() => {
    if (!window.location.pathname.startsWith('/account')) {
      rememberPanelReturn(window.location.pathname);
      window.location.replace('/account/');
    }
  }, []);

  // Authentication belongs to the account surface. Keep the product shell
  // quiet while the redirect happens instead of presenting a second login UI.
  return <WorkspaceSkeleton />;
}

const overviewActivityLimit = 10;

function Overview({ features, activeModules, totalCases, plan, guildId, guildName, guildIcon, onOpen }: {
  features: Feature[];
  activeModules?: number;
  totalCases?: number;
  plan: string;
  guildId?: string;
  guildName: string;
  guildIcon?: string | null;
  onOpen: (path: string) => void;
}) {
  const [activity, setActivity] = useState<{ records: number; helperActions: number } | null>();
  useEffect(() => {
    if (!guildId) return;
    const controller = new AbortController();
    void api.activityFeed('all', undefined, { signal: controller.signal }, overviewActivityLimit).then(result => {
      if (controller.signal.aborted) return;
      if (!validActivityFeed(result, guildId)) throw new Error('Invalid activity response');
      setActivity({ records: result.events.length, helperActions: result.events.filter(event => event.helper).length });
    }).catch(() => {
      if (!controller.signal.aborted) setActivity(null);
    });
    return () => controller.abort();
  }, [guildId]);

  const [loadedProfile, setProfile] = useState<Awaited<ReturnType<typeof api.botProfile>> | null>(null);
  const profile = loadedProfile?.guildId === guildId ? loadedProfile : null;
  useEffect(() => {
    if (!guildId) return;
    const controller = new AbortController();
    void api.botProfile(guildId, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted && result.guildId === guildId) setProfile(result);
    }).catch(() => {
      // A missing profile endpoint or unavailable Discord connection still leaves the overview usable.
    });
    return () => controller.abort();
  }, [guildId]);

  const choices = [
    { key: 'protection.antispam', label: helperText('Protection') },
    { key: 'support.welcome', label: helperText('Welcome flow') },
    { key: 'community.levels', label: overviewText('Levels & XP') },
  ];
  return <section className="vozen-overview" aria-labelledby="route-heading">
    <header className="vozen-overview__header">
      <h1 id="route-heading" data-route-heading tabIndex={-1}>{helperText('Overview')}</h1>
    </header>
    <div className="vozen-overview__columns">
      <div className="vozen-overview__stack">
        <section className="vozen-overview__panel vozen-overview__snapshot">
          <div className="vozen-overview__server">
            <span className="vozen-overview__server-icon" aria-hidden="true">{guildIcon
              ? <img src={guildIcon} alt="" />
              : Array.from(guildName)[0]}</span>
            <div className="vozen-overview__server-copy">
              <h2>{overviewText('Server snapshot')}</h2>
              <bdi className="vozen-overview__server-name">{guildName}</bdi>
            </div>
          </div>
          <dl className="vozen-overview__metrics">
            <div><dt>{helperText('Active modules')}</dt><dd>{activeModules ?? '—'}</dd></div>
            <div><dt>{helperText('Moderation cases')}</dt><dd>{totalCases ?? '—'}</dd></div>
            <div><dt>{helperText('Current plan')}</dt><dd>{plan}</dd></div>
          </dl>
          <div className="vozen-overview__actions">
            <button type="button" className="vozen-overview__features" onClick={() => onOpen('#/features')}>
              {helperPageLabel('features', 'Features')} <span className="vozen-overview__arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </section>
        <button type="button" className="vozen-overview__panel vozen-overview__activity" onClick={() => onOpen('#/activity')}>
          <span className="vozen-overview__activity-header">
            <span className="vozen-overview__activity-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            </span>
            <strong>{helperText('Recent activity')}</strong>
            <span className="vozen-overview__arrow" aria-hidden="true">→</span>
          </span>
          <span className="vozen-overview__activity-stats">
            <span><span>{overviewText('Records')}</span><b>{activity?.records ?? '—'}</b></span>
            <span><span>{overviewText('Helper actions')}</span><b>{activity?.helperActions ?? '—'}</b></span>
          </span>
          {activity && activity.records > 0 && <span className="vozen-overview__activity-bar" aria-hidden="true">
            <span style={{ width: `${activity.helperActions / activity.records * 100}%` }} />
          </span>}
          <small className="vozen-overview__activity-caption">
            {activity ? overviewText('Up to {limit} recent records').replace('{limit}', String(overviewActivityLimit))
              : guildId && activity === undefined ? activityText('Loading…') : activityText('Could not load activity.')}
          </small>
        </button>
      </div>
      <div className="vozen-overview__stack">
        <section className="vozen-overview__panel vozen-overview__choices">
          <h2>{overviewText('Your choices')}</h2>
          {choices.map(item => {
            const feature = features.find(entry => entry.key === item.key);
            const available = Boolean(feature && feature.available !== false);
            const enabled = available && feature?.enabled;
            return <button type="button" className="vozen-overview__row" key={item.key} disabled={!available} onClick={() => onOpen(`#/config/${item.key}`)}>
              <span><strong>{item.label}</strong><small className={`vozen-overview__state${enabled ? ' is-on' : ''}`}>{overviewText(!available ? 'Unavailable' : enabled ? 'On' : 'Off')}</small></span>
              {available && <span className="vozen-overview__edit">{helperText('Edit')} <span aria-hidden="true">→</span></span>}
            </button>;
          })}
          <button type="button" className="vozen-overview__row" onClick={() => onOpen('#/rank-card')}>
            <span><strong>{overviewText('XP card')}</strong><small>{overviewText('Colours and background')}</small></span>
            <span className="vozen-overview__edit">{helperText('Edit')} <span aria-hidden="true">→</span></span>
          </button>
        </section>
        <button type="button" className="vozen-overview__panel vozen-overview__profile"
          aria-label={overviewText('Open Bot Profile')} onClick={() => onOpen('#/bot-profile')}>
          <span className="vozen-overview__profile-banner">
            {profile?.bannerUrl && <img src={profile.bannerUrl} alt="" />}
          </span>
          <span className="vozen-overview__profile-body">
            <img src={profile?.avatarUrl || '/assets/settings-helper.png'} alt="" />
            <span className="vozen-overview__profile-copy"><small>{botProfileTitle()}</small><strong><bdi>{profile?.nick || 'Vozen Helper'}</bdi> <span className="vozen-overview__app-badge">APP</span></strong></span>
            <span className="vozen-overview__profile-arrow" aria-hidden="true">→</span>
          </span>
          <span className="vozen-overview__profile-overlay" aria-hidden="true">
            <span>{overviewText('Open Bot Profile')} <span className="vozen-overview__profile-arrow">→</span></span>
          </span>
        </button>
      </div>
    </div>
  </section>;
}
function quotaPlanLabel(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return value === 'Free' || value === 'free' ? helperText('Free') : String(value);
  }

  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const named = record.name ?? record.plan ?? record.tier;

    if (typeof named === 'string' || typeof named === 'number') {
      return named === 'Free' || named === 'free' ? helperText('Free') : String(named);
    }

    const firstKey = Object.keys(record)[0];
    if (firstKey) {
      return firstKey;
    }
  }

  return overviewText('Unavailable');
}

function RetryPlan({ onRetry }: { onRetry: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return <button type="button" className="secondary full" disabled={busy}
    onClick={() => { setBusy(true); void onRetry().finally(() => setBusy(false)); }}>{helperText('Try again')}</button>;
}

/** A feature that was on when Premium ended keeps running, but its settings are locked: this is its off switch. */
function StillRunning({ featureKey, onTurnOff }: { featureKey: string; onTurnOff: (key: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<HelperMessage>('');
  async function turnOff() {
    setBusy(true);
    setError('');
    try {
      await onTurnOff(featureKey);
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not turn this feature off. Try again.'))));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="still-running">
      <p className="tip"><b>{helperText('Still running')}</b> <span>{helperText('This feature keeps working here without Premium. You can turn it off and its settings stay saved, but turning it on again needs Premium.')}</span></p>
      <button type="button" className="secondary full" disabled={busy} onClick={() => void turnOff()}>{helperText('Turn off')}</button>
      {error && <p className="tip" role="alert">{localizedMessage(error)}</p>}
    </div>
  );
}

function FeatureCatalogue({
  premiumAction,
  onTurnOff,
  onRecheckPlan,
  features,
  catalogue,
  filter,
  setFilter,
  search,
  setSearch,
  onOpen,
}: {
  features: Feature[];
  catalogue: Feature[];
  premiumAction: ReactNode;
  onTurnOff: (key: string) => Promise<void>;
  onRecheckPlan: () => Promise<void>;
  filter: Category;
  setFilter: (value: Category) => void;
  search: string;
  setSearch: (value: string) => void;
  onOpen: (key: string) => void;
}) {
  const [categoryChosen, setCategoryChosen] = useState(Boolean(search) || new URLSearchParams(location.search).has('category'));
  const uniqueFeatures = Array.from(new Map(visibleWelcomeFeatures(features).filter(item => item.key !== 'studio.rank_card').map((item) => [item.key, item])).values());
  const maturityCounts = uniqueFeatures.reduce(
    (counts, feature) => {
      const maturity = feature.maturity ?? (feature.available ? 'operational' : 'planned');
      counts[maturity] = (counts[maturity] ?? 0) + 1;
      return counts;
    },
    {} as Record<string, number>,
  );
  const operationalCount = maturityCounts.operational ?? 0;
  const limitedAvailabilityCount = maturityCounts.beta ?? 0;
  const requirementCount = maturityCounts.blocked ?? 0;
  // Every adapter-backed topic has a real configuration page, including
  // integrations that are blocked until credentials or an approval exist.
  // Keep “configurable” aligned with the API contract (52 topics), while the
  // card itself still prevents publication and explains the blocked
  // dependency.  Excluding blocked entries here made the panel report 45 and
  // suggested that seven topics were missing rather than waiting on a
  // legitimate external requirement.
  const configurableCount = uniqueFeatures.filter(
    (feature) => feature.configurable !== false,
  ).length;
  return (
    <section className={!categoryChosen && !search ? 'catalog-select-category' : ''}>
      <div className="catalog-toolbar">
        <div>
          <small className="eyebrow">{helperText('HELPER CATALOG')}</small>
          <h2>{helperText('Choose what your server needs')}</h2>
          <p>
            {helperText('Open a feature to configure all settings and review a safe simulation.')}
          </p>
        </div>
        <input
          className="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={helperText('Search features…')}
          aria-label={helperText('Search features')}
          autoComplete="off"
        />
      </div>
      <div className="feature-summary" aria-label={helperText('Feature catalogue status')}>
        <span className="summary-item">
          <b>{uniqueFeatures.length}</b> {helperText('modules in the catalog')}
        </span>
        <span className="summary-item summary-configurable">
          <b>{configurableCount}</b> {helperText('configurable')}
        </span>
        <span className="summary-item summary-ready">
          <b>{operationalCount}</b> {helperText('operational')}
        </span>
        <span className="summary-item summary-beta">
          <b>{limitedAvailabilityCount}</b> {helperText('limited availability')}
        </span>
        {requirementCount > 0 && (
          <span className="summary-item summary-requirements">
            <b>{requirementCount}</b> {helperText('await credentials or approval')}
          </span>
        )}
      </div>
      <div className="filters">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            className={filter === category.id ? 'filter active' : 'filter'}
            aria-pressed={filter === category.id}
            onClick={() => {setCategoryChosen(true);setFilter(category.id);}}
          >
            {category.id==='all'?helperText('All features'):helperText(category.label)} · {visibleWelcomeFeatures(catalogue).filter(feature=>category.id==='all'||feature.category===category.id).length}
          </button>
        ))}
      </div>
      <div className="feature-grid">
        {uniqueFeatures.map((feature) => {
          const translatedFeature = localizedFeature(feature);
          const maturity = feature.maturity ?? (feature.available ? 'operational' : 'planned');
          const configurable = feature.configurable ?? feature.available;
          const premiumLocked = Boolean(feature.premium_required && !feature.premium_unlocked);
          const planMissing = planUnknown(feature);
          // A blocked feature may expose a contract so the user can inspect
          // its requirements, but it must never look publishable until its
          // external dependency/approval is ready.
          const canConfigure = configurable && maturity !== 'blocked' && !premiumLocked;
          const healthStatus = feature.health?.status;
          const dependencies = feature.health?.dependencies ?? [];
          const label =
            planMissing
              ? helperText('Unavailable')
              : premiumLocked
              ? helperText('Premium required')
              : healthStatus === 'misconfigured'
              ? helperText('Check configuration')
              : healthStatus === 'degraded'
                ? helperText('Degraded')
                : healthStatus === 'dependency_down'
                  ? helperText('Missing dependency')
                  : maturity === 'operational'
              ? feature.enabled
                ? helperText('Active')
                : helperText('Available')
              : maturity === 'beta'
                ? helperText('Limited availability')
                : maturity === 'blocked'
                  ? helperText('Blocked')
                  : maturity === 'degraded'
                    ? helperText('Needs attention')
                    : helperText('Planned');
          return (
            <article className="feature card" key={feature.key}>
              <div className="feature-top">
                <span className={`feature-icon ${feature.category}`}>
                  {feature.category === 'protection'
                    ? '◈'
                    : feature.category === 'community'
                      ? '✦'
                      : '▤'}
                </span>
                <span
                  className={
                    feature.enabled && maturity === 'operational'
                      ? 'pill on'
                      : premiumLocked && !planMissing
                        ? 'pill premium-lock'
                      : maturity === 'blocked' || planMissing
                        ? 'pill muted'
                        : 'pill'
                  }
                >
                  {premiumLocked && !planMissing && <span className="premium-lock-icon" aria-hidden="true">🔒</span>}
                  {label}
                </span>
              </div>
              <h3>{translatedFeature.label}</h3>
              <p className={premiumLocked ? 'feature-premium-description' : undefined}>
                {planMissing
                  ? errorText(PLAN_UNAVAILABLE)
                  : premiumLocked
                  ? helperText('Unlock Vozen Premium for this server to configure it.')
                  : translatedFeature.description}
              </p>
              {maturity === 'blocked' && feature.issues?.[0]?.message && (
                <p className="tip feature-requirement">{localizedIssue(feature.issues[0])}</p>
              )}
              {maturity === 'blocked' && dependencies.length > 0 && (
                <details className="feature-dependencies">
                  <summary>{helperText('Activation requirements')}</summary>
                  <ul>
                    {dependencies.slice(0, 4).map((dependency) => (
                      <li key={dependency}>{helperText(dependency)}</li>
                    ))}
                  </ul>
                </details>
              )}
              {premiumLocked && feature.running_without_premium && <StillRunning featureKey={feature.key} onTurnOff={onTurnOff} />}
              {planMissing ? <RetryPlan onRetry={onRecheckPlan} /> : premiumLocked ? premiumAction : (
                <button
                  type="button"
                  className="secondary full"
                  disabled={!canConfigure && maturity !== 'blocked'}
                  onClick={() => onOpen(feature.key)}
                >
                  {feature.key === 'studio.rank_card'
                    ? helperText('Customise')
                    : canConfigure
                      ? helperText('Configure')
                      : maturity === 'blocked'
                        ? helperText('View requirements')
                        : helperText('View plan')}
                </button>
              )}
            </article>
          );
        })}
      </div>
      {!features.length && (
        <div className="empty card">{helperText('No features match this filter.')}</div>
      )}
    </section>
  );
}

function FeatureDetail({
  premiumAction,
  onTurnOff,
  onRecheckPlan,
  premiumGuildId,
  premiumGuildName,
  onPremiumActivated,
  bannerPremium,
  bannerPlanUnknown,
  bannerEditor,
  feature,
  schema,
  context,
  config,
  enabled,
  revision,
  onEnabled,
  onChange,
  onFlush,
  onRolePanel,
  onRolePanelReplaced,
  onRepair,
  onTest,
  testing,
  onRestore,
  templates,
  onTemplatesChange,
  providerHealth,
  saving,
  onBack,
}: {
  bannerPremium: boolean;
  bannerPlanUnknown: boolean;
  premiumAction: ReactNode;
  onTurnOff: (key: string) => Promise<void>;
  onRecheckPlan: () => Promise<void>;
  premiumGuildId: string;
  premiumGuildName: string;
  onPremiumActivated: () => Promise<void>;
  bannerEditor: import('react').ReactNode;
  feature?: Feature;
  schema: FeatureSchema | null;
  context: GuildContext | null;
  config: FeatureConfig;
  enabled: boolean;
  revision: number;
  onEnabled: (value: boolean) => void;
  onChange: (key: string, value: unknown) => void;
  onFlush: () => void;
  onRolePanel: (panel: RolePanelRecord | null) => Promise<boolean>;
  onRolePanelReplaced: (messageId: string, next: string | null) => void;
  onRepair: () => void;
  onTest: (visualDemo?: boolean) => void;
  testing: boolean;
  onRestore?: () => void;
  templates: StudioTemplate[];
  onTemplatesChange: (templates: StudioTemplate[]) => void;
  providerHealth: ProviderSubscriptionHealth | null;
  saving: boolean;
  onBack: () => void;
}) {
  const [createdResources, setCreatedResources] = useState<{guildId:string;channels:GuildContext['channels']} | null>(null);
  const rememberCreatedResource = (channel: GuildContext['channels'][number]) => {
    if (!context) return;
    setCreatedResources(previous => ({guildId:context.guildId,channels:[...(previous?.guildId === context.guildId ? previous.channels.filter(item => item.id !== channel.id) : []),channel]}));
  };
  const localResources = createdResources?.guildId === context?.guildId ? createdResources?.channels ?? [] : [];
  const resourceContext = context && localResources.length ? {
    ...context, channels:[...context.channels.filter(channel => !localResources.some(item => item.id === channel.id)),...localResources],
  } : context;
  const translatedFeature = feature ? localizedFeature(feature) : undefined;
  const templateOptions: [string, string][] = [
    ['', helperText('No template')],
    ...templates.map((template) => [template.id, `${template.name} (v${template.version})`] as [string, string]),
  ];
  const rawSections: SectionSpec[] = schema?.sections.map((section) => ({
    ...section,
    fields: section.fields.map((field) => ({
      ...field,
      kind: field.kind as FieldSpec['kind'],
      options: field.key === 'templateId' ? templateOptions : field.options,
    })),
  })) ?? (localPreviewMode ? spec(feature?.key ?? '') : []);
  const sections = rawSections.map(section => ({ ...section, fields: section.fields.filter(field => field.key !== 'bannerEnabled') }))
    .map(section => localizedSection(section, feature?.key));
  const premiumLocked = Boolean(feature?.premium_required && !feature.premium_unlocked);
  // Keep blocked providers discoverable, but do not expose a save/enable
  // form that can only fail at publication time. Their detail page is a
  // requirements view until the backend reports a non-blocked maturity.
  const configurable = (feature?.configurable ?? true) && feature?.maturity !== 'blocked';
  if (premiumLocked)
    return (
      <section className="detail-page">
        <button type="button" className="back-link" onClick={onBack}>
          {helperText('← Back to features')}
        </button>
        <div className="detail-intro card detail-premium-lock">
          <div>
            <small className="eyebrow">{helperText('PREMIUM FEATURE')}</small>
            <h2>{translatedFeature?.label ?? helperText('Feature')}</h2>
            <p>{translatedFeature?.description ?? helperText('Adjust this feature for your server.')}</p>
            {planUnknown(feature) ? <p className="tip" role="status">{errorText(PLAN_UNAVAILABLE)}</p> : <p className="tip detail-premium-lock__message">
              <span aria-hidden="true">🔒</span>{' '}
              {helperText('Premium is required on this server. When a Premium seat is assigned to it, this feature unlocks automatically.')}
            </p>}
            {feature?.running_without_premium && <StillRunning featureKey={feature.key} onTurnOff={onTurnOff} />}
          </div>
          {planUnknown(feature) ? <RetryPlan onRetry={onRecheckPlan} /> : premiumAction}
        </div>
      </section>
    );
  if (!configurable)
    return (
      <section className="detail-page">
        <button type="button" className="back-link" onClick={onBack}>
          {helperText('← Back to features')}
        </button>
        <div className="detail-intro card">
          <div>
            <small className="eyebrow">{feature?.maturity === 'blocked' ? helperText('EXTERNAL REQUIREMENTS') : helperText('ROADMAP')}</small>
            <h2>{translatedFeature?.label ?? helperText('Feature')}</h2>
            <p>{translatedFeature?.description ?? helperText('This area is in the Vozen Helper roadmap.')}</p>
            <p className="tip">
              {feature?.issues?.[0] ? localizedIssue(feature.issues[0]) :
                helperText('The operational adapter is not available for this server yet. Activation remains unavailable until integration, permissions, and rollback are ready.')}
            </p>
            {feature?.health?.dependencies && feature.health.dependencies.length > 0 && (
              <div className="requirement-list">
                <strong>{helperText('What is missing')}</strong>
                <ul>
                  {feature.health.dependencies.map((dependency) => (
                    <li key={dependency}>{helperText(dependency)}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  if (!schema && !localPreviewMode)
    return (
      <section className="detail-page">
        <button type="button" className="back-link" onClick={onBack}>
          {helperText('← Back to features')}
        </button>
        <div className="detail-intro card">
          <div>
            <small className="eyebrow">{helperText('ADAPTER UNAVAILABLE')}</small>
            <h2>{translatedFeature?.label ?? helperText('Feature')}</h2>
            <p>
              {helperText('The dashboard did not receive this feature contract. Refresh the page or check the API status before publishing changes.')}
            </p>
          </div>
        </div>
      </section>
    );
  const scam = feature?.key === 'protection.antiscam';
  const raid = feature?.key === 'protection.anti_raid';
  const join = feature?.key === 'protection.join_gate';
  const moderation = feature?.key === 'management.moderation';
  const audit = feature?.key === 'management.audit';
  const welcome = feature?.key === 'support.welcome';
  const tickets = feature?.key === 'support.tickets';
  const roles = feature?.key === 'community.role_panels';
  const layoutPanel = hasFeatureLayout(feature?.key);
  // Existing feature components keep their behaviour inside the shared layout.
  const layoutSlots = (key: string): Record<string, ReactNode> => ({
    'management.templates': { manager: <TemplateManager templates={templates} onChange={onTemplatesChange} localPreviewMode={localPreviewMode} /> },
    'management.custom_commands': { manager: <CustomCommandManager enabled={Boolean(feature?.enabled)} revision={revision} localPreviewMode={localPreviewMode} /> },
    'management.workflows': { manager: <WorkflowManager enabled={enabled} revision={revision} localPreviewMode={localPreviewMode} /> },
    'utility.reminders': { manager: <RemindersManager enabled={enabled} localPreviewMode={localPreviewMode} /> },
    'community.economy': { shop: <EconomyShop key={context?.guildId} context={context} localPreviewMode={localPreviewMode} /> },
    'community.leaderboard': { preview: <LeaderboardPreview enabled={enabled} localPreviewMode={localPreviewMode} revision={revision} /> },
    'social.youtube': providerHealth ? { health: <ProviderHealthPanel health={providerHealth} /> } : {},
  } as Record<string, Record<string, ReactNode>>)[key] ?? {};
  const layoutFieldSetup = (featureKey: string, key: string): ReactNode => {
    const remember = (field: string) => (resource: GuildContext['channels'][number]) => { rememberCreatedResource(resource); onChange(field, resource.id); };
    if (featureKey === 'community.starboard' && key === 'channel')
      return <StarboardChannel key={context?.guildId} context={context} onCreated={remember('channel')} />;
    if (localPreviewMode) return null;
    if (featureKey === 'community.birthdays' && key === 'channel')
      return <BirthdayChannel key={context?.guildId} context={context} onCreated={remember('channel')} />;
    if (featureKey === 'utility.temp_channels' && key === 'categoryId')
      return <TempCategoryCreate key={`${context?.guildId}:temp-category`} context={context} onCreated={remember('categoryId')} />;
    return null;
  };
  if (layoutPanel || roles || tickets || welcome || audit || moderation || join || raid || scam || feature?.key === 'protection.antispam') {
    const fields = sections.flatMap(section => section.fields);
    const canSimulate = layoutPanel || roles || tickets || welcome || audit || moderation || join || raid || scam;
    const needsRepair = canSimulate && !localPreviewMode && revision > 0 && publicationNeedsRepair(feature?.discordApply, feature?.health?.status);
    return (
      <section className="detail-page antispam-page" onBlur={onFlush}>
        <div className="spam-navigation">
          <button type="button" className="back-link" onClick={onBack}>{helperText('← Back to features')}</button>
        </div>
        {layoutPanel && feature ? <FeatureSettingsPanel key={feature.key + ':' + premiumGuildId} featureKey={feature.key}
          title={translatedFeature?.label ?? helperText('Feature')} keys={fields.map(field => field.key)}
          enabled={enabled} saving={saving} onEnabled={onEnabled} onTest={() => onTest(true)}
          onRestore={onRestore} onRepair={needsRepair ? onRepair : undefined}
          slots={layoutSlots(feature.key)}
          actions={['social.youtube', 'social.twitch', 'social.rss', 'social.podcasts'].includes(feature.key)
            ? <button type="button" className="secondary" disabled={testing} onClick={() => onTest()}>{helperText('Send a test to Discord')}</button> : undefined}
          renderField={key => {
            const field = fields.find(field => field.key === key);
            if (!field) return null;
            const featureKey = feature?.key ?? '';
            const pollChannel = featureKey === 'management.polls' && key === 'channel' ? {
              label: helperText('Default channel (optional)'),
              help: helperText('Leave empty to post each poll in the channel where you use /poll. Choose a channel to send all polls there.'),
              emptyLabel: helperText('Channel where you use /poll'),
            } : {};
            return <>
              <FieldControl field={{ ...localizedField(field, featureKey), ...featureFieldCopy(featureKey, helperLocale(), key), ...pollChannel }}
                value={config[key]} context={resourceContext} onChange={onChange} />
              {layoutFieldSetup(featureKey, key)}
            </>;
          }} /> : roles ?<RolePanelSettings key={feature.key + ':' + premiumGuildId} keys={fields.map(field => field.key)}
          config={config} context={resourceContext} enabled={enabled} saving={saving}
          onEnabled={onEnabled} onTest={() => onTest(true)} onRestore={onRestore} onRepair={needsRepair ? onRepair : undefined}
          manager={openForm => <RolePanelManager key={premiumGuildId} context={resourceContext} localPreviewMode={localPreviewMode} revision={revision}
            onChoose={async panel => { if (await onRolePanel(panel)) openForm(); }} onReplaced={onRolePanelReplaced} />}
          renderField={key => {
            const field = fields.find(field => field.key === key);
            if (!field) return null;
            const copy = rolePanelCopy[helperLocale()];
            const presentation = key === 'selectionMode' ? { label: copy.mode, help: copy.modeHelp,
              options: [['multiple', copy.multiple], ['unique', copy.unique]] as [string, string][] }
              : key === 'removeOnUnselect' ? { label: copy.remove, help: copy.removeHelp }
              : key === 'maxRoles' ? { label: copy.commandLimit, help: copy.commandHelp } : {};
            return <FieldControl field={{ ...localizedField(field, 'community.role_panels'), ...presentation }}
              value={config[key]} context={resourceContext} onChange={onChange} />;
          }} /> : tickets ? <TicketsSettingsPanel key={feature.key + ':' + premiumGuildId} keys={fields.map(field => field.key)}
          enabled={enabled} saving={saving} onEnabled={onEnabled} onTest={() => onTest(true)}
          onRestore={onRestore} onRepair={needsRepair ? onRepair : undefined}
          renderField={key => {
            const field = fields.find(field => field.key === key);
            if (!field) return null;
            return <><FieldControl field={localizedField(ticketSettingCopy(field, 'en'), 'support.tickets')}
              value={config[key]} context={resourceContext} onChange={onChange} />
              {!localPreviewMode && (key === 'panelChannel' || key === 'categoryId') &&
                <TicketPanelChannel key={`${context?.guildId}:${key}`} category={key === 'categoryId'} context={context}
                  onCreated={channel => { rememberCreatedResource(channel); onChange(key, channel.id); }} />}
            </>;
          }} /> : welcome ? <WelcomeSettingsPanel key={feature.key + ':' + premiumGuildId} keys={fields.map(field => field.key)}
          enabled={enabled} guideEnabled={config.guideEnabled === true} sendDm={config.sendDm === true} saving={saving}
          onEnabled={onEnabled} onTest={() => onTest(true)}
          onRestore={onRestore} onRepair={needsRepair ? onRepair : undefined}
          renderField={key => {
            if (key === 'steps') return <WelcomeGuideSteps value={config.steps} onChange={steps => onChange('steps', steps)} />;
            const field = fields.find(field => field.key === key);
            if (!field) return null;
            const copy = localizedField(welcomeSettingCopy(field, 'en'), 'support.welcome');
            const unavailable = field.kind === 'channel' && !resourceContext?.capabilities.channelSelectors
              || field.kind === 'role' && !resourceContext?.capabilities.roleSelectors;
            return <FieldControl field={{ ...copy, help: unavailable ? undefined : copy.help }}
              value={config[key]} context={resourceContext} onChange={onChange} />;
          }} /> : <ProtectionSettings key={feature?.key + ':' + premiumGuildId} kind={audit ? 'audit' : moderation ? 'moderation' : join ? 'join' : raid ? 'raid' : scam ? 'scam' : 'spam'} title={translatedFeature?.label ?? helperText('Feature')}
          keys={fields.map(field => field.key)}
          enabled={enabled} onEnabled={onEnabled} onTest={() => onTest(canSimulate)}
          onRepair={needsRepair ? onRepair : undefined}
          alertOnly={audit ? config.shadowMode === true : config.alertOnly === true} saving={saving} onRestore={onRestore}
          renderField={(key, copy, inline) => {
            const field = fields.find(field => field.key === key);
            return field ? <FieldControl field={{ ...field, ...copy }} value={config[key]} context={resourceContext} onChange={onChange} inline={inline} /> : null;
          }} />}
      </section>
    );
  }
  return (
    <section className="detail-page" onBlur={onFlush}>
      <button type="button" className="back-link" onClick={onBack}>
        {helperText('← Back to features')}
      </button>
      {feature?.key === 'community.achievements' && <section className="settings-activation card">        <label className="switch-row">
          <span>
            <b>{enabled ? helperText('Active') : helperText('Disabled')}</b>
            {feature?.key !== 'community.achievements' && <small>{helperText('The Helper applies this configuration on the server.')}</small>}
          </span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => onEnabled(event.target.checked)}
          />
        </label>
</section>}
      <div className={`detail-layout${feature?.key === 'community.achievements' ? ' detail-layout--achievements' : ''}`}>
        <div className="detail-sections">
          {feature?.key === 'community.levels' && (
            <LevelsSettings key={premiumGuildId} config={config} keys={sections.flatMap(section => section.fields.map(field => field.key))}
              context={resourceContext} locale={helperLocale()} premium={bannerPremium} onChange={onChange}
              renderField={key => {
                const field = sections.flatMap(section => section.fields).find(field => field.key === key);
                return field ? <FieldControl key={key} field={localizedField({...field,...levelSettingCopy(key,'en'),...(key === 'announceTemplate' ? {kind:'textarea' as const} : {})}, 'community.levels')}
                  value={config[key]} context={resourceContext} onChange={onChange} /> : null;
              }}
              customization={bannerPremium ? bannerEditor : bannerPlanUnknown ? <><p className="tip" role="status">{errorText(PLAN_UNAVAILABLE)}</p><RetryPlan onRetry={onRecheckPlan} /></> : <PremiumBannerSwitch key={premiumGuildId} guildId={premiumGuildId} guildName={premiumGuildName} onActivated={onPremiumActivated} />} />
          )}
          {feature?.key === 'management.templates' && (
            <TemplateManager
              templates={templates}
              onChange={onTemplatesChange}
              localPreviewMode={localPreviewMode}
            />
          )}
          {feature?.key === 'management.custom_commands' && (
            <CustomCommandManager enabled={Boolean(feature.enabled)} revision={revision} localPreviewMode={localPreviewMode} />
          )}
          {feature?.key === 'management.workflows' && (
            <WorkflowManager enabled={enabled} revision={revision} localPreviewMode={localPreviewMode} />
          )}
          {feature?.key === 'utility.reminders' && (
            <RemindersManager enabled={enabled} localPreviewMode={localPreviewMode} />
          )}
          {feature?.key === 'social.tiktok' && !localPreviewMode && <TikTokConnection />}
          {(['community.levels','community.achievements'].includes(feature?.key || '') ? [] : sections).map((section) => (
            <ConfigSection
              key={section.title}
              section={feature?.key === 'management.polls' ? {...section,fields:section.fields.map(field => field.key === 'channel' ? {
                ...field,
                label: helperText('Default channel (optional)'),
                help: helperText('Leave empty to post each poll in the channel where you use /poll. Choose a channel to send all polls there.'),
                emptyLabel: helperText('Channel where you use /poll'),
              } : field)} : section}
              config={config}
              context={resourceContext}
              onChange={onChange}
              beforeFields={feature?.key === 'community.starboard' && section.fields.some(field => field.key === 'channel')
                ? <StarboardChannel key={context?.guildId} context={context} onCreated={channel => {
                    rememberCreatedResource(channel);onChange('channel',channel.id);
                  }} /> : feature?.key === 'support.tickets' && !localPreviewMode && section.fields.some(field => field.key === 'panelChannel')
                ? <TicketPanelChannel key={`${context?.guildId}:tickets`} context={context} onCreated={channel => {
                    rememberCreatedResource(channel); onChange('panelChannel', channel.id);
                  }} /> : undefined}
              channelSetup={feature?.key === 'community.birthdays' && !localPreviewMode && section.fields.some(field => field.key === 'channel')
                ? <BirthdayChannel key={context?.guildId} context={context} onCreated={channel => {
                    rememberCreatedResource(channel); onChange('channel', channel.id);
                  }} /> : undefined}
              categorySetup={feature?.key === 'support.tickets' && !localPreviewMode && section.fields.some(field => field.key === 'categoryId')
                ? <TicketPanelChannel key={`${context?.guildId}:category`} category context={context} onCreated={channel => {
                    rememberCreatedResource(channel); onChange('categoryId', channel.id);
                  }} /> : feature?.key === 'utility.temp_channels' && !localPreviewMode && section.fields.some(field => field.key === 'categoryId')
                ? <TempCategoryCreate key={`${context?.guildId}:temp-category`} context={context} onCreated={category => {
                    rememberCreatedResource(category); onChange('categoryId', category.id);
                  }} /> : undefined}
            />
          ))}
          {feature?.key === 'community.economy' && <EconomyShop key={context?.guildId} context={context} localPreviewMode={localPreviewMode} />}
          {feature?.key === 'community.leaderboard' && (
            <LeaderboardPreview enabled={enabled} localPreviewMode={localPreviewMode} revision={revision} />
          )}
          {feature?.key === 'community.achievements' && <AchievementSettings guildId={!localPreviewMode && enabled ? premiumGuildId : undefined} onTest={onTest} />}

        </div>
        {feature?.key !== 'community.achievements' && <aside className="detail-aside card">
          <section className="settings-activation"><h3>{translatedFeature?.label}</h3><p>{translatedFeature?.description}</p>        <label className="switch-row">
          <span>
            <b>{enabled ? helperText('Active') : helperText('Disabled')}</b>
            {feature?.key !== 'community.achievements' && <small>{helperText('The Helper applies this configuration on the server.')}</small>}
          </span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => onEnabled(event.target.checked)}
          />
        </label>
</section>
          <section className="settings-review">
          <div>
            <small className="eyebrow">{helperText('AUTOMATIC SAVING')}</small>
            <h3>{helperText('Review safely')}</h3>
            <p>
              {helperText('Use the simulation to see what would happen. It never deletes messages or punishes members.')}
            </p>
          </div>
          <button type="button" className="secondary full" disabled={testing} onClick={() => onTest()}>
            {feature?.key === 'social.youtube' ||
            feature?.key === 'social.twitch' ||
            feature?.key === 'social.rss' ||
            feature?.key === 'social.podcasts'
              ? helperText('Send a test to Discord')
              : helperText('Simulate configuration')}
          </button>
          <button type="button" className="secondary full" disabled={!onRestore || saving} onClick={onRestore}>{helperText('Restore defaults')}</button>
          {providerHealth && <ProviderHealthPanel health={providerHealth} />}
          {!localPreviewMode &&
            feature?.health?.status &&
            feature.health.status !== 'ready' &&
            revision > 0 && (
              <button type="button" className="secondary full" onClick={onRepair} disabled={saving}>
                {helperText('Repair publication')}
              </button>
            )}
          </section>
        </aside>}
      </div>
    </section>
  );
}

function TikTokConnection() {
  const [status, setStatus] = useState<Awaited<ReturnType<typeof api.tiktokOAuthStatus>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<HelperMessage>('');

  useEffect(() => {
    const load = createLoadGuard();
    void api.tiktokOAuthStatus({ signal: load.signal })
      .then((value) => {
        if (load.isCurrent()) setStatus(value);
      })
      .catch((cause) => {
        if (load.isCurrent() && !isAbortError(cause)) {
          setError(() => () => (helperText('Could not check the TikTok connection.')));
        }
      });
    return load.dispose;
  }, []);

  async function connect() {
    setBusy(true);
    setError('');
    try {
      const result = await api.startTikTokOAuth();
      window.location.assign(result.authorization_url);
    } catch {
      setError(() => () => (helperText('Could not start TikTok authorization.')));
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError('');
    try {
      await api.disconnectTikTokOAuth();
      setStatus({ connected: false });
    } catch {
      setError(() => () => (helperText('Could not remove the TikTok connection.')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="config-section card">
      <small className="eyebrow">{helperText('TIKTOK ACCOUNT')}</small>
      <h3>
        {status?.connected
          ? helperText('TikTok connected')
          : helperText('Connect the account that publishes the videos')}
      </h3>
      <p>
        {status?.connected
          ? helperText('Monitoring {account}. Tokens are encrypted on the server.', {
              account: status.displayName || status.openId || 'TikTok',
            })
          : helperText('Authorize only your public profile and video list. Helper cannot publish or change content.')}
      </p>
      {error && <p className="tip feature-requirement" role="alert">{localizedMessage(error)}</p>}
      {status?.connected ? (
        <button type="button" className="secondary" onClick={disconnect} disabled={busy}>
          {busy
            ? helperText('Disconnecting…')
            : helperText('Disconnect TikTok')}
        </button>
      ) : (
        <button type="button" className="primary" onClick={connect} disabled={busy || status === null}>
          {busy
            ? helperText('Opening TikTok…')
            : helperText('Connect TikTok')}
        </button>
      )}
    </section>
  );
}

function ProviderHealthPanel({ health }: { health: ProviderSubscriptionHealth }) {
  const labels: Record<ProviderSubscriptionHealth['status'], string> = {
    ready: helperText('Ready'),
    degraded: helperText('Degraded'),
    dependency_down: helperText('Dependency unavailable'),
  };
  const provider = health.provider === 'rss' ? 'RSS' : health.provider === 'youtube' ? 'YouTube' : 'Twitch';
  const source =
    health.provider === 'youtube'
      ? health.latestVideo?.title
      : health.provider === 'rss'
        ? health.feed?.latestTitle
        : health.channel?.displayName;
  return (
    <div className={`provider-health ${health.status}`} role="status">
      <div className="provider-health-heading">
        <span className="eyebrow">{helperText('HEALTH')} · {provider}</span>
        <strong>{labels[health.status]}</strong>
      </div>
      <p>
        {(health.message ? helperText(health.message) : undefined) ??
          (health.status === 'ready'
            ? helperText('The provider responded and this subscription can be tested.')
            : helperText('Check the configured credentials and provider.'))}
      </p>
      {source && <small>{helperText('Latest source: {source}', { source })}</small>}
      {health.failureCount > 0 && <small>{helperText('Consecutive failures: {count}', { count: health.failureCount })}</small>}
      {health.lastError && <small className="provider-health-error">{helperText('Latest error: {error}', { error: errorText(health.lastError) })}</small>}
    </div>
  );
}

export function TemplateManager({
  templates,
  onChange,
  localPreviewMode,
}: {
  templates: StudioTemplate[];
  onChange: (templates: StudioTemplate[]) => void;
  localPreviewMode: boolean;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<HelperMessage>('');
  async function createTemplate() {
    if (localPreviewMode || !name.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api.createStudioTemplate({
        name: name.trim(),
        description: description.trim(),
        modules: [],
        config: { content: content.trim() },
      });
      onChange([...templates, result.template]);
      setName('');
      setDescription('');
      setContent('');
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not save the template.'))));
    } finally {
      setBusy(false);
    }
  }
  async function removeTemplate(id: string) {
    if (localPreviewMode || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.deleteStudioTemplate(id);
      onChange(templates.filter((template) => template.id !== id));
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not delete the template.'))));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="config-section card">
      <div className="section-heading">
        <div>
          <small className="eyebrow">{helperText('REAL SERVER TEMPLATES')}</small>
          <h3>{helperText('Save a message template')}</h3>
          <p>
            {localPreviewMode
              ? helperText('Connect the panel to a Helper API to create templates for a real guild.')
              : helperText('Templates are stored for this server only.')}
          </p>
        </div>
      </div>
      <div className="field-grid">
        <label className="field">
          <span><b>{helperText('Template name')}</b><small>{helperText('Use a clear name your team will recognise.')}</small></span>
          <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="field">
          <span><b>{helperText('Description')}</b><small>{helperText('Optional context for the next administrator.')}</small></span>
          <input value={description} maxLength={500} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <label className="field">
          <span><b>{helperText('Default message')}</b><small>{helperText('Optional content used by welcome and guided-channel templates. Supports {member} and {server}.')}</small></span>
          <textarea value={content} maxLength={2000} rows={3} onChange={(event) => setContent(event.target.value)} />
        </label>
      </div>
      <button
        type="button"
        className="secondary"
        onClick={() => void createTemplate()}
        disabled={localPreviewMode || busy || !name.trim()}
      >
        {busy ? helperText('Saving…') : helperText('Save template')}
      </button>
      {error && <p className="tip" role="alert">{localizedMessage(error)}</p>}
      {templates.length > 0 && (
        <div className="template-list">
          {templates.map((template) => (
            <div className="template-row" key={template.id}>
              <div><b>{template.name}</b><small>{template.description || helperText('No description')} · v{template.version}</small></div>
              <button
                type="button"
                className="ghost"
                onClick={() => void removeTemplate(template.id)}
                disabled={localPreviewMode || busy}
              >
                {helperText('Delete')}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// `enabled` is the saved value: the API refuses a new command until the switch is stored.
export function CustomCommandManager({ enabled, revision, localPreviewMode }: { enabled: boolean; revision: number; localPreviewMode: boolean }) {
  const [commands, setCommands] = useState<CustomCommand[]>([]);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [editingName, setEditingName] = useState<string | null>(null);
  const [limit, setLimit] = useState(100);
  const [maxResponseLength, setMaxResponseLength] = useState(1000);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!localPreviewMode);
  const [error, setError] = useState<HelperMessage>('');

  useEffect(() => {
    if (localPreviewMode) return;
    let cancelled = false;
    setError('');
    void api.customCommands()
      .then((result) => {
        if (cancelled) return;
        setCommands(result.commands);
        setLimit(result.limit);
        setMaxResponseLength(result.maxResponseLength);
      })
      .catch((cause) => {
        if (!cancelled) setError(() => () => (errorText(cause, helperText('Could not load custom commands.'))));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [localPreviewMode, revision]);

  function resetForm() {
    setName('');
    setContent('');
    setEditingName(null);
  }

  function beginEdit(command: CustomCommand) {
    setEditingName(command.name);
    setName(command.name);
    setContent(command.content);
    setError('');
  }

  async function saveCommand() {
    const normalizedName = name.trim().toLowerCase();
    if (localPreviewMode || busy || !normalizedName || !content.trim()) return;
    if (!editingName && commands.some((command) => command.name === normalizedName)) {
      setError(() => () => (errorText('custom_command_exists')));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = editingName
        ? await api.updateCustomCommand(editingName, content.trim())
        : await api.createCustomCommand(normalizedName, content.trim());
      setCommands((current) => editingName
        ? current.map((command) => command.name === editingName ? result.command : command)
        : [...current, result.command].sort((a, b) => a.name.localeCompare(b.name)));
      resetForm();
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not save the custom command.'))));
      // Somebody else added it after this list was loaded: show it, so that it can be edited.
      if (cause instanceof ApiError && cause.code === 'custom_command_exists')
        await api.customCommands().then((result) => setCommands(result.commands)).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  async function removeCommand(commandName: string) {
    if (localPreviewMode || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.deleteCustomCommand(commandName);
      setCommands((current) => current.filter((command) => command.name !== commandName));
      if (editingName === commandName) resetForm();
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not delete the custom command.'))));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="config-section card">
      <div className="section-heading">
        <div>
          <small className="eyebrow">{helperText('SERVER RESPONSES')}</small>
          <h3>{helperText('Custom commands')}</h3>
          <p>
            {helperText('Create simple responses for your server. The prefix and limits are configured above; here you manage the content the Helper actually publishes.')}
          </p>
        </div>
      </div>
      <div className="tip">
        <b>{helperText('Available variables')}</b>
        <span>{helperText('{user}, {channel}, {server} and {args}. Global mentions are neutralized by the Helper.')}</span>
      </div>
      {!localPreviewMode && !loading && !enabled && (
        <p className="tip" role="status">{helperText('Turn this feature on to add commands.')}</p>
      )}
      {loading && <p className="tip" role="status">{helperText('Loading commands for this server…')}</p>}
      <div className="field-grid">
        <label className="field">
          <span><b>{editingName ? helperText('Command name') : helperText('New command')}</b><small>{helperText('Use only letters, numbers, hyphens, or underscores. Maximum 32 characters.')}</small></span>
          <input
            value={name}
            maxLength={32}
            disabled={Boolean(editingName) || localPreviewMode || busy || !enabled}
            onChange={(event) => setName(event.target.value)}
            placeholder={helperText('rules')}
          />
        </label>
        <label className="field">
          <span><b>{helperText('Response')}</b><small>{helperText('Up to {n} characters. The configured prefix will be used in Discord.', { n: maxResponseLength })}</small></span>
          <textarea
            value={content}
            maxLength={maxResponseLength}
            rows={3}
            disabled={localPreviewMode || busy || !enabled}
            onChange={(event) => setContent(event.target.value)}
            placeholder={helperText('View #rules to learn the server rules.')}
          />
        </label>
      </div>
      <div className="inline-actions">
        <button type="button" className="secondary" onClick={() => void saveCommand()} disabled={localPreviewMode || busy || !enabled || !name.trim() || !content.trim()}>
          {busy ? helperText('Saving…') : editingName ? helperText('Save command') : helperText('Add command')}
        </button>
        {editingName && <button type="button" className="ghost" onClick={resetForm} disabled={busy}>{helperText('Cancel edit')}</button>}
        <small>{helperText('{used}/{limit} commands used', { used: commands.length, limit })}</small>
      </div>
      {error && <p className="tip" role="alert">{localizedMessage(error)}</p>}
      {!localPreviewMode && !loading && commands.length === 0 && <p className="tip">{helperText('No commands yet. Add the first one above.')}</p>}
      {commands.length > 0 && (
        <div className="template-list" aria-label={helperText('Custom commands')}>
          {commands.map((command) => (
            <div className="template-row" key={command.name}>
              <div><b>{command.name}</b><small>{command.content}</small></div>
              <div className="inline-actions">
                <button type="button" className="ghost" onClick={() => beginEdit(command)} disabled={busy}>{helperText('Edit')}</button>
                <button type="button" className="ghost" onClick={() => void removeCommand(command.name)} disabled={busy}>{helperText('Delete')}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function LeaderboardPreview({
  enabled,
  localPreviewMode,
  revision,
}: {
  enabled: boolean;
  localPreviewMode: boolean;
  revision: number;
}) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [maxEntries, setMaxEntries] = useState(10);
  const [isPublic, setIsPublic] = useState(true);
  const [loading, setLoading] = useState(!localPreviewMode);
  const [error, setError] = useState<HelperMessage>('');

  useEffect(() => {
    if (localPreviewMode) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    void api.leaderboard()
      .then((result) => {
        if (cancelled) return;
        setEntries(result.entries);
        setMaxEntries(result.maxEntries);
        setIsPublic(result.public);
      })
      .catch((cause) => {
        if (!cancelled) setError(() => () => (errorText(cause, helperText('Could not load the leaderboard.'))));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [localPreviewMode, revision]);

  return (
    <section className="config-section card">
      <div className="section-heading">
        <div>
          <small className="eyebrow">{helperText('XP COMMUNITY')}</small>
          <h3>{helperText('Leaderboard preview')}</h3>
          <p>{helperText('Preview of the ranking that the Helper publishes with /leaderboard. It only lists members who chose to appear.')}</p>
        </div>
        <span className="status-pill">{isPublic ? helperText('Public') : helperText('Private')}</span>
      </div>
      {!localPreviewMode && !enabled && (
        <p className="tip" role="status">{helperText('Enable the XP leaderboard and save the settings to publish it in Discord.')}</p>
      )}
      {loading && <p className="tip" role="status">{helperText('Loading the latest XP ranking…')}</p>}
      {error && <p className="tip" role="alert">{localizedMessage(error)}</p>}
      {!loading && !error && enabled && entries.length === 0 && (
        <p className="tip">{helperText('No members to show yet. Members appear only after they use /leaderboard-privacy show: True.')}</p>
      )}
      {!loading && !error && entries.length > 0 && (
        <div className="template-list" aria-label={helperText('Leaderboard preview')}>
          {entries.slice(0, 10).map((entry) => (
            <div className="template-row" key={`${entry.userId}-${entry.rank}`}>
              <div>
                <b>#{entry.rank} · {entry.displayName || entry.userId}</b>
                <small>{entry.xp.toLocaleString(helperLocale())} {helperText("XP")}</small>
              </div>
              <span className="status-pill">{entry.rank <= maxEntries ? helperText('Included') : helperText('Hidden')}</span>
            </div>
          ))}
          {entries.length > 10 && (
            <p className="tip"><span aria-hidden="true">…</span>{' '}{helperText('{count} more members in /leaderboard.', { count: entries.length - 10 })}</p>
          )}
        </div>
      )}
    </section>
  );
}

function RemindersManager({
  enabled,
  localPreviewMode,
}: {
  enabled: boolean;
  localPreviewMode: boolean;
}) {
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [loading, setLoading] = useState(!localPreviewMode);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<HelperMessage>('');

  useEffect(() => {
    if (localPreviewMode) return;
    let cancelled = false;
    void api.reminders()
      .then((result) => {
        if (cancelled) return;
        setReminders(result.reminders);
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(() => () => (errorText(cause, helperText('Could not load reminders.'))));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [localPreviewMode]);

  async function cancel(id: number) {
    if (localPreviewMode || busyAction !== null || !enabled) return;
    setBusyAction(`cancel:${id}`);
    setError('');
    try {
      await api.cancelReminder(id);
      setReminders((current) => current.filter((reminder) => reminder.id !== id));
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not cancel the reminder.'))));
    } finally {
      setBusyAction(null);
    }
  }

  async function retry(id: number) {
    if (localPreviewMode || busyAction !== null || !enabled) return;
    setBusyAction(`retry:${id}`);
    setError('');
    try {
      await api.retryReminder(id);
      setReminders((current) => current.map((reminder) => (
        reminder.id === id
          ? { ...reminder, status: 'pending', attempts: 0, lastError: null, leaseUntil: null, executeAt: Date.now() }
          : reminder
      )));
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not retry the reminder.'))));
    } finally {
      setBusyAction(null);
    }
  }

  const statusCounts = reminders.reduce<Record<string, number>>((counts, reminder) => {
    counts[reminder.status] = (counts[reminder.status] ?? 0) + 1;
    return counts;
  }, {});

  return (
    <section className="config-section card">
      <div className="section-heading">
        <div>
          <small className="eyebrow">{helperText('SCHEDULED ACTIONS')}</small>
          <h3>{helperText('Pending reminders')}</h3>
          <p>{helperText('See reminders created with /remind and cancel them before they are sent.')}</p>
        </div>
        <span className="status-pill">
          {helperText('{n} scheduled', { n: reminders.length })}
          {statusCounts.dead ? ` · ${helperText('{n} failed', { n: statusCounts.dead })}` : ''}
        </span>
      </div>
      {!localPreviewMode && !enabled && (
        <p className="tip" role="status">{helperText('Enable reminders and save the policy before scheduling new messages.')}</p>
      )}
      {loading && <p className="tip" role="status">{helperText('Loading scheduled reminders…')}</p>}
      {error && <p className="tip" role="alert">{localizedMessage(error)}</p>}
      {!loading && reminders.length === 0 && (
        <p className="tip">{helperText('No pending reminders. Members can create one with /remind in Discord.')}</p>
      )}
      {reminders.length > 0 && (
        <div className="template-list" aria-label={helperText('Pending reminders')}>
          {reminders.map((reminder) => (
            <div className="template-row" key={reminder.id}>
              <div>
                <b>#{reminder.id} · {formatDate(reminder.executeAt)}</b>
                <small>
                  {reminder.text || helperText('Reminder')}
                  {reminder.repeat ? ` · ${helperText('repeats {value}', { value: reminder.repeat })}${reminder.remaining == null ? '' : ` (${helperText('{n} left', { n: reminder.remaining })})`}` : ''}
                  {reminder.timezone ? ` · ${reminder.timezone}` : ''}
                </small>
                <span className={`status-pill reminder-status-${reminder.status}`}>
                  {reminder.status === 'dead' ? helperText('Failed — retry required') : helperT(`helper.reminderStatus.${reminder.status}`, reminder.status)}
                  {reminder.attempts > 0 ? ` · ${helperText('{n} attempt(s)', { n: reminder.attempts })}` : ''}
                </span>
                {reminder.lastError ? <small className="tip">{errorText(reminder.lastError)}</small> : null}
              </div>
              <div className="button-row">
                {reminder.status === 'dead' && (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => void retry(reminder.id)}
                    disabled={localPreviewMode || !enabled || busyAction !== null}
                  >
                    {busyAction === `retry:${reminder.id}` ? helperText('Retrying…') : helperText('Retry now')}
                  </button>
                )}
                <button
                type="button"
                className="ghost"
                onClick={() => void cancel(reminder.id)}
                disabled={localPreviewMode || !enabled || busyAction !== null}
              >
                {busyAction === `cancel:${reminder.id}` ? helperText('Cancelling…') : helperText('Cancel')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function isSafeWorkflowReaction(value: string): boolean {
  const characters = Array.from(value);
  return characters.length > 0
    && characters.length <= 16
    && characters.every((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint > 0x7f
        && !/\s/u.test(character)
        && character !== '<'
        && character !== '>'
        && character !== ':';
    });
}

function WorkflowManager({
  enabled,
  revision,
  localPreviewMode,
}: {
  enabled: boolean;
  revision: number;
  localPreviewMode: boolean;
}) {
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  const [limit, setLimit] = useState(10);
  const [planLimit, setPlanLimit] = useState(0);
  const [maxReplyLength, setMaxReplyLength] = useState(1000);
  const [name, setName] = useState('');
  const [condition, setCondition] = useState('');
  const [action, setAction] = useState<'reply' | 'react'>('reply');
  const [payload, setPayload] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!localPreviewMode);
  const [error, setError] = useState<HelperMessage>('');

  useEffect(() => {
    if (localPreviewMode) return;
    let cancelled = false;
    setError('');
    void api.workflows()
      .then((result) => {
        if (cancelled) return;
        setWorkflows(result.workflows);
        setLimit(result.maxWorkflows);
        setPlanLimit(result.planLimit);
        setMaxReplyLength(result.maxReplyLength);
      })
      .catch((cause) => {
        if (!cancelled) setError(() => () => (errorText(cause, helperText('Could not load workflows.'))));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [localPreviewMode, revision]);

  async function create() {
    const trimmedName = name.trim();
    const trimmedCondition = condition.trim();
    const trimmedPayload = payload.trim();
    if (localPreviewMode || busy || !enabled || !trimmedName || !trimmedPayload) return;
    if (action === 'reply' && trimmedPayload.length > maxReplyLength) {
      setError(() => () => (helperText('Reply must be {n} characters or fewer.', { n: maxReplyLength })));
      return;
    }
    if (action === 'react' && !isSafeWorkflowReaction(trimmedPayload)) {
      setError(() => () => (helperText('Reactions use one Unicode emoji or a short safe token (maximum 16 characters).')));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api.createWorkflow({
        name: trimmedName,
        trigger: 'message',
        condition: trimmedCondition || undefined,
        action,
        payload: trimmedPayload,
      });
      setWorkflows((current) => [
        {
          id: result.id,
          name: trimmedName,
          trigger: 'message',
          condition: trimmedCondition,
          action,
          payload: trimmedPayload,
          enabled: true,
        },
        ...current,
      ]);
      setName('');
      setCondition('');
      setPayload('');
    } catch (cause) {
      const ownLimitReached = cause instanceof ApiError && cause.code === 'workflow_quota_exceeded' && limit < planLimit;
      setError(() => () => (ownLimitReached
        ? helperText('This server has its own limit of {limit}. To add more, change "{field}" on this page. Your plan allows up to {plan}.', { limit, field: helperText('Maximum workflows'), plan: planLimit })
        : errorText(cause, helperText('Could not create the workflow.'))));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(workflow: WorkflowRecord) {
    if (localPreviewMode || busy || !enabled) return;
    setBusy(true);
    setError('');
    try {
      await api.updateWorkflow(workflow.id, !workflow.enabled);
      setWorkflows((current) => current.map((item) =>
        item.id === workflow.id ? { ...item, enabled: !item.enabled } : item,
      ));
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not update the workflow.'))));
    } finally {
      setBusy(false);
    }
  }

  async function remove(workflow: WorkflowRecord) {
    if (localPreviewMode || busy || !enabled) return;
    setBusy(true);
    setError('');
    try {
      await api.deleteWorkflow(workflow.id);
      setWorkflows((current) => current.filter((item) => item.id !== workflow.id));
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not delete the workflow.'))));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="config-section card">
      <div className="section-heading">
        <div>
          <small className="eyebrow">{helperText('REAL AUTOMATIONS')}</small>
          <h3>{helperText('Workflow builder')}</h3>
          <p>{helperText('Create safe message rules: when text contains a condition, the Helper replies or adds a reaction.')}</p>
        </div>
      </div>
      {!localPreviewMode && !enabled && (
        <p className="tip" role="status">{helperText('Enable this feature and save the settings above to manage automations.')}</p>
      )}
      {loading && <p className="tip" role="status">{helperText('Loading automations for this server…')}</p>}
      <div className="field-grid">
        <label className="field">
          <span><b>{helperText('Name')}</b><small>{helperText('A short name to find the rule.')}</small></span>
          <input value={name} maxLength={50} disabled={localPreviewMode || busy || !enabled} onChange={(event) => setName(event.target.value)} placeholder={helperText('welcome-reply')} />
        </label>
        <label className="field">
          <span><b>{helperText('When the message contains')}</b><small>{helperText('Plain text, no executable code.')}</small></span>
          <input value={condition} maxLength={200} disabled={localPreviewMode || busy || !enabled} onChange={(event) => setCondition(event.target.value)} placeholder={helperText('rules')} />
        </label>
        <label className="field">
          <span><b>{helperText('Action')}</b><small>{helperText('Actions are limited to prevent loops and spam.')}</small></span>
          <select value={action} disabled={localPreviewMode || busy || !enabled} onChange={(event) => setAction(event.target.value as 'reply' | 'react')}>
            <option value="reply">{helperText('Reply to the message')}</option>
            <option value="react">{helperText('Add reaction')}</option>
          </select>
        </label>
        <label className="field">
          <span><b>{action === 'reply' ? helperText('Response') : helperText('Emoji/reaction')}</b><small>{action === 'reply' ? helperText('Up to {n} characters.', { n: maxReplyLength }) : helperText('Unicode emoji, up to 16 characters; custom emojis remain blocked for security.')}</small></span>
          <textarea value={payload} maxLength={action === 'reply' ? maxReplyLength : 16} rows={2} disabled={localPreviewMode || busy || !enabled} onChange={(event) => setPayload(event.target.value)} placeholder={action === 'reply' ? helperText('View #rules to learn the rules.') : '✅'} />
        </label>
      </div>
      <div className="inline-actions">
        <button type="button" className="secondary" onClick={() => void create()} disabled={localPreviewMode || busy || !enabled || !name.trim() || !payload.trim()}>
          {busy ? helperText('Saving…') : helperText('Add automation')}
        </button>
        <small>{helperText('{used}/{limit} automations used', { used: workflows.length, limit })}</small>
      </div>
      {error && <p className="tip" role="alert">{localizedMessage(error)}</p>}
      {!localPreviewMode && !loading && workflows.length === 0 && <p className="tip">{helperText('No automations yet. Add the first one above.')}</p>}
      {workflows.length > 0 && (
        <div className="template-list" aria-label={helperText('Workflows')}>
          {workflows.map((workflow) => (
            <div className="template-row" key={workflow.id}>
              <div>
                <b>{workflow.name}</b>
                <small>{helperText('when contains “{condition}”', { condition: workflow.condition || helperText('any text') })} · {workflow.action === 'react' ? helperText('reacts with {value}', { value: workflow.payload }) : helperText('replies: {value}', { value: workflow.payload })}</small>
              </div>
              <div className="inline-actions">
                <button type="button" className="ghost" onClick={() => void toggle(workflow)} disabled={busy || localPreviewMode || !enabled}>{workflow.enabled ? helperText('Disable') : helperText('Enable')}</button>
                <button type="button" className="ghost" onClick={() => void remove(workflow)} disabled={busy || localPreviewMode || !enabled}>{helperText('Delete')}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function RolePanelManager({
  context,
  localPreviewMode,
  revision,
  onChoose,
  onReplaced,
}: {
  context: GuildContext | null;
  localPreviewMode: boolean;
  revision: number;
  onChoose: (panel: RolePanelRecord | null) => Promise<void>;
  onReplaced: (messageId: string, next: string | null) => void;
}) {
  const [panels, setPanels] = useState<RolePanelRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!localPreviewMode);
  const [error, setError] = useState<HelperMessage>('');
  const copy = rolePanelCopy[helperLocale()];

  useEffect(() => {
    if (localPreviewMode) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    void api.rolePanels()
      .then((result) => {
        if (context?.guildId && result.guildId !== context.guildId) throw new Error('guild_changed');
        if (!cancelled) setPanels(result.panels);
      })
      .catch((cause) => {
        if (!cancelled) setError(() => () => (errorText(cause, helperText('Could not load role panels.'))));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [localPreviewMode, context?.guildId, revision]);

  const channelName = (id?: string) => context?.channels.find((channel) => channel.id === id)?.name;
  const roleNames = (ids?: string[]) =>
    (ids ?? []).map((id) => context?.roles.find((role) => role.id === id)?.name ?? helperText('Unavailable resource')).join(', ');

  async function remove(messageId: string) {
    if (localPreviewMode || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.deleteRolePanel(messageId);
      onReplaced(messageId, null);
      setPanels((current) => current.filter((panel) => panel.message_id !== messageId));
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not delete the role panel.'))));
    } finally {
      setBusy(false);
    }
  }

  async function repair(messageId: string) {
    if (localPreviewMode || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api.repairRolePanel(messageId);
      onReplaced(messageId, result.messageId);
      setPanels((current) => current.map((panel) => panel.message_id === messageId
        ? { ...panel, message_id: result.messageId }
        : panel));
    } catch (cause) {
      setError(() => () => (errorText(cause, helperText('Could not repair the role panel.'))));
    } finally {
      setBusy(false);
    }
  }

  async function choose(panel: RolePanelRecord | null) {
    if (busy) return;
    setBusy(true);
    try {
      await onChoose(panel);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="spam-group role-panel-manager" aria-busy={loading}>
      <div className="section-heading">
        <div>
          <h3>{copy.published}</h3><p className="role-panel-hint">{copy.manageHint}</p>
        </div>
        {panels.length > 0 && <div className="inline-actions">
          <button type="button" className="secondary" onClick={() => void choose(null)} disabled={busy || loading}>{copy.newPanel}</button>
        </div>}
      </div>
      {loading && <div className="spam-settings-skeleton" role="status" aria-label={helperText('Loading panels for this server…')}>
        <span className="helper-skeleton__pulse spam-placeholder-input" />
        <span className="helper-skeleton__pulse spam-placeholder-input" />
      </div>}
      {!localPreviewMode && !loading && !error && panels.length === 0 && (
        <p className="tip">{copy.empty}</p>
      )}
      {panels.length > 0 && (
        <div className="template-list" aria-label={helperText('Role panels')}>
          {panels.map((panel) => (
            <div className="template-row" key={panel.message_id}>
              <div>
                <b>{panel.title || helperText('Role panel')}</b>
                <small>
                  #{channelName(panel.channel_id) ?? helperText('unknown channel')} · {roleNames(panel.role_ids) || helperText('no roles')} · {panel.selection_mode === 'unique' ? copy.unique : copy.multiple}
                </small>
              </div>
              <div className="inline-actions">
                <button type="button" className="ghost" onClick={() => void choose(panel)} disabled={busy || loading}>{copy.edit}</button>
                <button type="button" className="ghost" onClick={() => void repair(panel.message_id)} disabled={busy || loading}>{helperText('Repair')}</button>
                <button type="button" className="ghost" onClick={() => void remove(panel.message_id)} disabled={busy || loading}>{helperText('Delete')}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {error && <p className="tip" role="alert">{localizedMessage(error)}</p>}
    </section>
  );
}

// Some API contracts still supply Portuguese product copy. Keep the translation source English.
const schemaEnglishSource: Record<string, string> = {
  "Deteta padrões de flood, repetição e menções com limites seguros.": "Detects flooding, repetition and mentions with safe limits.",
  "Número de mensagens do mesmo membro antes de sinalizar.": "Number of messages from the same member before flagging.",
  "As mensagens antigas saem automaticamente desta janela.": "Older messages automatically leave this window.",
  "Janela de tempo (segundos)": "Time window (seconds)",
  "Repetições iguais": "Identical repetitions",
  "Resposta automática": "Automatic response",
  "Limite de menções por mensagem": "Mention limit per message",
  "Mensagens nestes canais não entram no avaliador.": "Messages in these channels are excluded from evaluation.",
  "Membros com um destes cargos não entram no avaliador.": "Members with any of these roles are excluded from evaluation.",
  "O Helper publica aqui o motivo e o modo da decisão.": "Helper posts the reason and decision mode here.",
  "Canal de registo": "Log channel",
  "Mantém a deteção e auditoria, mas não aplica timeout.": "Keeps detection and auditing enabled without applying a timeout.",
  "Apenas alertar, sem aplicar castigo": "Alert only, without punishment",
  "Exceções e alertas": "Exceptions and alerts",
  "Optional: choose a template created in Models and importação.": "Optional: choose a template created in Message templates."
};

const optionLabels: Record<string, string> = {
  system: 'System', inter: 'Inter', roboto: 'Roboto', poppins: 'Poppins', space_grotesk: 'Space Grotesk', lexend: 'Lexend',
  ethereum: 'Ethereum', polygon: 'Polygon', arbitrum: 'Arbitrum', base: 'Base',
  erc20: 'ERC-20', erc721: 'ERC-721', erc1155: 'ERC-1155', medium: 'Medium', high: 'High', very_high: 'Very high',
};

function localizedField(field: FieldSpec, featureKey = ''): FieldSpec {
  if (field.key === 'public' && featureKey === 'community.leaderboard') return {
    ...field,
    label: helperText('Show the /leaderboard response to everyone in the channel'),
    help: helperText('On: everyone in the channel can see the response. Off: only the person using the command can see it.'),
  };
  if (field.key === 'maxEntries' && featureKey === 'community.leaderboard') return {
    ...field, min: 1, max: 100,
    label: helperText('Maximum members in /leaderboard'),
    help: helperText('Between 1 and 100 members in /leaderboard. The preview shows at most 10.'),
  };
  if (field.key === 'maxEntries' && featureKey === 'utility.emojis') return {
    ...field,
    label: helperText('Emojis listed by /emojis'),
    help: helperText('Number of custom emojis listed by /emojis. This does not limit emoji usage.'),
  };
  if (field.key === 'defaultCapacity' && featureKey === 'community.events') field = { ...field, label: 'Participant limit (optional)', help: '0 = unlimited.' };
  const label = helperText(schemaEnglishSource[field.label] ?? field.label);
  const help = field.help
    ? helperText(schemaEnglishSource[field.help] ?? field.help)
    : undefined;
  const options = field.options?.map((entry) => {
    const [value, source] = Array.isArray(entry) ? entry : [entry, entry];
    const fallback = Array.isArray(entry) ? source : optionLabels[source] ?? source;
    return [value, field.key === 'templateId' && value !== '' ? fallback : helperText(fallback)] as [string, string];
  });
  return { ...field, label, help, options, emptyLabel: field.emptyLabel ? helperText(field.emptyLabel) : undefined };
}

// Label the settings page shows for a field, used in messages about that field.
function shownFieldLabel(field: FieldSpec, featureKey: string): string {
  const source = featureKey === 'support.tickets' ? ticketSettingCopy(field, 'en')
    : featureKey === 'support.welcome' ? welcomeSettingCopy(field, 'en')
    : featureKey === 'community.levels' ? { ...field, ...levelSettingCopy(field.key, 'en') } : field;
  return featureFieldCopy(featureKey, helperLocale(), field.key).label ?? localizedField(source, featureKey).label;
}

function localizedSection(section: SectionSpec, featureKey = ''): SectionSpec {
  return {
    ...section,
    title: featureKey === 'community.leaderboard'
      ? helperText('Leaderboard settings')
      : helperText(schemaEnglishSource[section.title] ?? section.title),
    description: featureKey === 'community.leaderboard' ? '' : helperText(schemaEnglishSource[section.description] ?? section.description),
    fields: section.fields.map(field => localizedField(field, featureKey)),
  };
}

function WelcomeGuideSteps({value, onChange}: {value: unknown; onChange: (steps: string[]) => void}) {
  const options = welcomeStepOptions('en');
  const selected = Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string')
    : typeof value === 'string' ? value.split(',').map(item => item.trim()).filter(Boolean)
    : value === undefined ? ['rules', 'introductions', 'channels'] : [];
  const other = selected.filter(step => !options.some(option => option.value === step));
  return <fieldset className="welcome-settings__steps">
    <legend>{helperText('Buttons to include')}</legend>
    <div className="welcome-settings__choices">{[...options, ...other.map(value => ({value, label: value}))].map(option => <label key={option.value}>
      <input type="checkbox" checked={selected.includes(option.value)}
        disabled={selected.length === 1 && selected[0] === option.value}
        onChange={event => onChange(changeWelcomeStep(selected, option.value, event.currentTarget.checked))} />
      <span>{other.includes(option.value) ? helperText('Saved option: {value}', {value: option.value}) : helperText(option.label)}</span>
    </label>)}</div>
    {selected.length === 1 && <small>{helperText('Keep at least one option selected.')}</small>}
  </fieldset>;
}

function ConfigSection({
  section,
  config,
  context,
  onChange,
  beforeFields,
  categorySetup,
  channelSetup,
}: {
  section: SectionSpec;
  config: FeatureConfig;
  context: GuildContext | null;
  onChange: (key: string, value: unknown) => void;
  beforeFields?: import('react').ReactNode;
  categorySetup?: import('react').ReactNode;
  channelSetup?: import('react').ReactNode;
}) {
  const renderField = (field: FieldSpec) => <FieldControl field={field} key={field.key}
    value={config[field.key]} context={context} onChange={onChange} />;
  const ticketGroups = section.fields.some(field => field.key === 'panelChannel')
    && section.fields.some(field => field.key === 'categoryId') ? ticketSettingsGroups('en').map(group => ({...group, title: helperText(group.title), description: helperText(group.description)})) : null;
  const welcomeGroups = section.fields.some(field => field.key === 'guideEnabled')
    && section.fields.some(field => field.key === 'message') ? welcomeSettingsGroups('en').map(group => ({...group, title: helperText(group.title), description: helperText(group.description)})) : null;
  const renderWelcomeField = (field:FieldSpec) => {
    if (field.key === 'steps') return <WelcomeGuideSteps value={config.steps} onChange={steps => onChange('steps',steps)} />;
    const copy = localizedField(welcomeSettingCopy(field,'en'), 'support.welcome');
    const unavailable = field.kind === 'channel' && !context?.capabilities.channelSelectors
      || field.kind === 'role' && !context?.capabilities.roleSelectors;
    return renderField({...copy,help:unavailable ? undefined : copy.help});
  };
  const starboardGroups = beforeFields && section.fields.some(field => field.key === 'threshold') ? [
    {title: helperText('Highlight rules'), keys: ['channel', 'threshold', 'emoji']},
    {title: helperText('Behaviour'), keys: ['allowSelfStar', 'includeImages']},
    {title: helperText('Exclusions'), keys: ['ignoredChannels', 'ignoredRoles']},
  ] : null;
  return (
    <section className={`config-section card${ticketGroups ? ' ticket-settings' : welcomeGroups ? ' welcome-settings' : section.fields.some(field => field.key === 'includeInviter') ? ' invite-settings' : ''}`}>
      <div className="section-heading">
        <div>
          {!ticketGroups && !welcomeGroups && <small className="eyebrow">{helperText('CONFIGURATION')}</small>}
          <h3>{welcomeGroups ? (helperText('Welcome setup')) : ticketGroups ? (helperText('Ticket setup')) : section.title}</h3>
          {!ticketGroups && !welcomeGroups && <p>{section.description}</p>}
        </div>
      </div>
      {welcomeGroups ? <div className="welcome-settings__groups">
        {welcomeGroups.map(group => {
          const fields = group.keys.flatMap(key => section.fields.filter(field => field.key === key));
          return fields.length ? <section className="welcome-settings__group" data-group={group.id} key={group.id} aria-label={group.title}>
            <h4>{group.title}</h4><p className="welcome-settings__hint">{group.description}</p>
            <div className="field-grid">{fields.map(field => <div key={field.key}
              className={['message','guideEnabled','steps','sendDm','dmMessage','farewellMessage'].includes(field.key) ? 'welcome-settings__wide' : undefined}>
              {renderWelcomeField(field)}
            </div>)}</div>
          </section> : null;
        })}
        <div className="field-grid">{section.fields.filter(field => !welcomeGroups.some(group => group.keys.includes(field.key))).map(renderField)}</div>
      </div> : ticketGroups ? <div className="ticket-settings__groups">
        {ticketGroups.map(group => {
          const fields = group.keys.flatMap(key => section.fields.filter(field => field.key === key));
          return fields.length ? <section className="ticket-settings__group" key={group.title} aria-label={group.title}>
            <h4>{group.title}</h4><p className="ticket-settings__hint">{group.description}</p>
            <div className="field-grid">{fields.map(field => field.key === 'categoryId' && categorySetup
              ? <div className="ticket-settings__category" key={field.key}>{renderField(localizedField(ticketSettingCopy(field, 'en'), 'support.tickets'))}{categorySetup}</div>
              : renderField(localizedField(ticketSettingCopy(field, 'en'), 'support.tickets')))}</div>
            {group.keys.includes('panelChannel') && beforeFields}
          </section> : null;
        })}
        <div className="field-grid">{section.fields.filter(field => !ticketGroups.some(group => group.keys.includes(field.key))).map(renderField)}</div>
      </div> : <>{beforeFields}{starboardGroups ? <div className="starboard-settings">
        {starboardGroups.map(group => {
          const fields = section.fields.filter(field => group.keys.includes(field.key));
          return fields.length ? <section className="starboard-settings__group" key={group.title} aria-label={group.title}>
            <h4>{group.title}</h4>
            <div className="field-grid">{fields.map(renderField)}</div>
          </section> : null;
        })}
        <div className="field-grid">{section.fields.filter(field => !starboardGroups.some(group => group.keys.includes(field.key))).map(renderField)}</div>
      </div> : <div className="field-grid">{section.fields.map(field => field.key === 'channel' && channelSetup
        ? <div key={field.key}>{renderField(field)}{channelSetup}</div> : field.key === 'categoryId' && categorySetup
        ? <div className="resource-create-field" key={field.key}>{renderField(field)}{categorySetup}</div> : renderField(field))}</div>}</>}
    </section>
  );
}
// Half-typed numbers stay in the box: only a value the field accepts is passed on. A refused one takes back
// what was accepted on the way to it, such as the 200 of 2000.
function NumberInput({ value, onValue, hint = true, ...input }: {
  value: number; onValue: (value: number) => void; hint?: boolean;
  min?: number; max?: number; step?: number; 'aria-label'?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const start = useRef(value);
  const accepted = (text: string) => text !== '' && Number(text) >= (input.min ?? -Infinity) && Number(text) <= (input.max ?? Infinity);
  const invalid = draft !== null && !accepted(draft);
  return <>
    <input {...input} type="number" value={draft ?? value} aria-invalid={invalid || undefined}
      onBlur={() => setDraft(null)}
      onChange={event => {
        const text = event.target.value;
        if (draft === null) start.current = value;
        setDraft(text);
        const next = accepted(text) ? Number(text) : start.current;
        if (next !== value) onValue(next);
      }} />
    {hint && invalid && input.min !== undefined && input.max !== undefined &&
      <small role="status">{helperText('Choose a value between {min} and {max}.', { min: input.min, max: input.max })}</small>}
  </>;
}

export function FieldControl({
  field,
  value,
  context,
  onChange,
  inline = false,
}: {
  field: FieldSpec;
  value: unknown;
  context: GuildContext | null;
  onChange: (key: string, value: unknown) => void;
  inline?: boolean;
}) {
  const [tagsDraft, setTagsDraft] = useState<string | null>(null);
  const normalized = value ?? (field.kind === 'toggle' ? false : field.kind === 'tags' || field.kind === 'channels' || field.kind === 'roles' ? [] : '');
  const resourceOptions = field.kind === 'category'
    ? (context?.channels ?? []).filter((option) => option.type === 'category')
    : field.kind === 'channel' || field.kind === 'channels'
      ? (context?.channels ?? []).filter((option) => option.type !== 'category')
      : field.key === 'staffRole'
        ? ticketStaffRoleOptions(context?.roles ?? [], context?.guildId)
        : (context?.roles ?? []);
  const multiple = field.kind === 'channels' || field.kind === 'roles';
  const isRoleResource = field.kind === 'role' || field.kind === 'roles';
  const requiresAssignment = roleRequiresAssignment(field.key);
  const selectedResourceIds = new Set(
    (Array.isArray(normalized) ? normalized : [normalized])
      .filter(
        (item): item is string | number =>
          typeof item === 'string' || typeof item === 'number',
      )
      .map(String)
      .filter(Boolean),
  );
  if (multiple) return <ResourceMultiSelect label={field.label} help={field.help}
    value={Array.from(selectedResourceIds)}
    disabled={!(isRoleResource ? context?.capabilities.roleSelectors : context?.capabilities.channelSelectors)}
    options={resourceOptions.map(option => ({id:option.id,
      label:isRoleResource ? roleResourceLabel(option,requiresAssignment) : `#${option.name}`,
      disabled:isRoleResource && isRoleResourceOptionDisabled(option,selectedResourceIds,requiresAssignment),
    }))} onChange={selected => onChange(field.key,selected)} />;
  if (field.kind === 'channel' || field.kind === 'category' || field.kind === 'role')
    return (
      <label className="field">
        <span>
          <b>{field.label}</b>
          <small>{field.help ?? (resourceOptions.length
            ? helperText('Select an existing resource.')
            : context && (isRoleResource ? context.capabilities.roleSelectors : context.capabilities.channelSelectors)
            ? helperText('No matching resources in this server.')
            : helperText('Discord resource data is not available yet.'))}</small>
        </span>
        <select
          value={String(normalized)}
          onChange={event => onChange(field.key,event.currentTarget.value)}
          disabled={!context?.capabilities.channelSelectors && (field.kind === 'channel' || field.kind === 'category') || !context?.capabilities.roleSelectors && field.kind === 'role'}
        >
          {<option value="">{field.emptyLabel ?? (field.key === 'staffRole'
            ? helperText('No staff notification — choose a role')
            : field.key === 'panelChannel'
              ? helperText('Choose the channel for the Open ticket button')
            : helperText('Choose a resource'))}</option>}
          {context && normalized !== '' && !resourceOptions.some(option => option.id === String(normalized)) &&
            <option value={String(normalized)}>{`${helperText('Unavailable resource')} (${String(normalized)})`}</option>}
          {resourceOptions.map((option) => {
            const roleOption = isRoleResource ? option : null;
            return (
              <option
                value={option.id}
                key={option.id}
                disabled={
                  roleOption
                    ? isRoleResourceOptionDisabled(roleOption, selectedResourceIds, requiresAssignment)
                    : false
                }
              >
                {roleOption
                  ? roleResourceLabel(roleOption, requiresAssignment)
                  : field.kind === 'category'
                    ? `▾ ${option.name}`
                    : `#${option.name}`}
              </option>
            );
          })}
        </select>
      </label>
    );
  if (field.kind === 'toggle')
    return (
      <label className="field toggle-field">
        <span>
          <b>{field.label}</b>
          {field.help && <small>{field.help}</small>}
        </span>
        <input
          type="checkbox"
          checked={Boolean(normalized)}
          onChange={(event) => onChange(field.key, event.target.checked)}
        />
      </label>
    );
  if (field.kind === 'textarea')
    return (
      <label className="field">
        <span>
          <b>{field.label}</b>
          {field.help && <small>{field.help}</small>}
        </span>
        <textarea
          value={String(normalized)}
          onChange={(event) => onChange(field.key, event.target.value)}
          rows={3}
        />
      </label>
    );
  if (field.kind === 'tags') {
    const savedTags = Array.isArray(normalized) ? normalized.join(', ') : String(normalized);
    return (
      <label className="field">
        <span>
          <b>{field.label}</b>
          <small>{field.help ?? helperText('Separate multiple values with commas.')}</small>
        </span>
        <input
          value={tagsDraft ?? savedTags}
          onBlur={() => setTagsDraft(null)}
          onChange={(event) => {
            const draft = event.target.value;
            setTagsDraft(draft);
            const tags = draft.split(',').map(item => item.trim()).filter(Boolean);
            if (tags.join(', ') !== savedTags) onChange(field.key, tags);
          }}
        />
      </label>
    );
  }
  if (field.kind === 'select')
    return (
      <label className="field">
        <span>
          <b>{field.label}</b>
          {field.help && <small>{field.help}</small>}
        </span>
        <select
          value={String(normalized)}
          onChange={(event) => onChange(field.key, event.target.value)}
        >
          {field.options?.map((entry) => {
            const [option, label] = Array.isArray(entry) ? entry : [entry, entry];
            return (
              <option value={option} key={option}>
                {label}
              </option>
            );
          })}
        </select>
      </label>
    );
  const input = field.kind === 'number' ? <NumberInput
    aria-label={inline ? field.label : undefined}
    hint={!inline}
    min={field.min}
    max={field.max}
    step={field.step ?? 1}
    value={Number(normalized)}
    onValue={(next) => onChange(field.key, next)}
  /> : <input
    aria-label={inline ? field.label : undefined}
    type={field.kind}
    min={field.min}
    max={field.max}
    maxLength={field.maxLength}
    step={field.step ?? 1}
    value={String(normalized)}
    onChange={(event) => onChange(field.key, event.target.value)}
  />;
  return inline ? input : (
    <label className="field">
      <span>
        <b>{field.label}</b>
        {field.help && <small>{field.help}</small>}
      </span>
      {input}
    </label>
  );
}

function formatDate(value?: number | string) {
  if (!value) return '—';
  const date =
    typeof value === 'number'
      ? new Date(value < 2_000_000_000 ? value * 1000 : value)
      : new Date(value);
  const locale = helperLocale() === 'pt' ? 'pt-PT' : helperLocale() === 'zh' ? 'zh-TW' : helperLocale();
  return Number.isNaN(date.valueOf())
    ? '—'
    : date.toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
}

function RankCardEditor({
  config,
  patch,
  onReset,
}: {
  config: RankCardConfig;
  patch: (next: Partial<RankCardConfig>) => void;
  onReset: () => void;
}) {
  const [filter, setFilter] = useState<'colors' | 'text' | 'background'>('colors');
  const editorRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const editor = editorRef.current;
    const preview = editor?.querySelector<HTMLElement>('.preview-panel');
    if (!editor || !preview) return;
    // Keep keyboard/automatic scrolling below the preview, including wrapped names.
    const measure = () => editor.style.setProperty('--rank-preview-space', `${preview.offsetHeight + 12}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(preview);
    measure();
    return () => observer.disconnect();
  }, []);
  return (
    <section ref={editorRef} className="editor-grid panel-editor-grid">
      <div className="rank-preview-dock">
      <div className="card preview-panel panel-preview-panel">
        <div className="card-title">
          <div>
            <small className="eyebrow">{helperText('LIVE PREVIEW')}</small>
            <h2>{helperText('This is how it appears in Discord')}</h2>
          </div>
          <span className="live-dot">{helperText('● live')}</span>
        </div>
        <RankPreview config={config} />
      </div>
      </div>
      <div className="card controls panel-controls">
        <div className="rank-filters" role="group" aria-label={helperText('Customize the card')}>
          {([
            ['colors', helperText('Colors')],
            ['text', helperText('Text')],
            ['background', helperText('Background & banners')],
          ] as const).map(([key, label]) => <button type="button" className={filter === key ? 'mode selected' : 'mode'} aria-pressed={filter === key} key={key} onClick={() => setFilter(key)}>{label}</button>)}
        </div>
        <div className="rank-filter-panel">
        {filter === 'text' && <><label>
          {helperText('Font')}
          <select value={config.font} onChange={(event) => patch({ font: event.target.value })}>
            <option value="system">{helperText("System")}</option>
            <option value="inter">Inter</option>
            <option value="roboto">Roboto</option>
            <option value="poppins">Poppins</option>
            <option value="space_grotesk">Space Grotesk</option>
            <option value="lexend">Lexend</option>
          </select>
        </label>
        <ColorField
          label={helperText('Text color')}
          value={config.text_color}
          swatches={swatches}
          onChange={(value) => patch({ text_color: value })}
        /></>}
        {filter === 'colors' && <><ColorField
          label={helperText('Primary color')}
          value={config.primary_color}
          swatches={swatches}
          onChange={(value) => patch({ primary_color: value, avatar_ring_color: value })}
        />
        <label>
          {helperText('Overlay opacity')} <output>{Math.round(config.overlay_opacity * 100)}%</output>
          <input
            type="range"
            min="0"
            max="0.85"
            step="0.01"
            value={config.overlay_opacity}
            onChange={(event) => patch({ overlay_opacity: Number(event.target.value) })}
          />
        </label></>}
        {filter === 'background' && <BackgroundPicker config={config} patch={patch} />}
        </div>
        <div className="actions rank-actions">
          <button type="button" className="secondary" onClick={onReset}>
            {helperText('Restore')}
          </button>
        </div>
      </div>
    </section>
  );
}
function BackgroundPicker({
  config,
  patch,
}: {
  config: RankCardConfig;
  patch: (next: Partial<RankCardConfig>) => void;
}) {
  const preset = config.background_preset;
  const pageSize = 8;
  const [page, setPage] = useState(() => Math.max(0, Math.floor(presetOptions.findIndex(([id]) => id === preset) / pageSize)));
  const pageCount = Math.ceil(presetOptions.length / pageSize);
  return (
    <div className="background-picker">
      <div className="background-modes">
        <button
          type="button"
          className={!preset ? 'mode selected' : 'mode'}
          onClick={() =>
            patch({ background_preset: null, background_url: null, background_data: null })
          }
        >
          {helperText('Solid color')}
        </button>
        <button
          type="button"
          className={preset ? 'mode selected' : 'mode'}
          onClick={() => {
            setPage(Math.max(0, Math.floor(presetOptions.findIndex(([id]) => id === preset) / pageSize)));
            patch({
              background_preset: preset ?? presetOptions[0][0],
              background_url: null,
              background_data: null,
            });
          }}
        >
          {helperText('Banners')}
        </button>
      </div>
      {preset ? (
        <><div className="banner-grid">
          {presetOptions.slice(page * pageSize, (page + 1) * pageSize).map(([id, label, webp, fallback]) => (
            <button
              type="button"
              className={preset === id ? 'banner-option selected' : 'banner-option'}
              data-preset={id}
              aria-pressed={preset === id}
              key={id}
              onClick={() =>
                patch({ background_preset: id, background_url: null, background_data: null })
              }
            >
              <picture>
                <source srcSet={webp} type="image/webp" />
                <img
                  src={fallback}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  width="640"
                  height="360"
                />
              </picture>
              <span>{helperText(label)}</span>
            </button>
          ))}
        </div>
        <div className="rank-banner-pages">
          <button type="button" className="mode" aria-label={helperText('Previous banners')} disabled={page === 0} onClick={() => setPage(page - 1)}>{helperText('Previous')}</button>
          <span role="status" aria-live="polite">{page + 1} / {pageCount}</span>
          <button type="button" className="mode" aria-label={helperText('Next banners')} disabled={page === pageCount - 1} onClick={() => setPage(page + 1)}>{helperText('Next')}</button>
        </div></>
      ) : (
        <ColorField
          label={helperText('Choose a background color')}
          value={config.background_color}
          swatches={['#101725', '#172033', '#1F2937', '#312E46', '#3B2434', '#243A36']}
          onChange={(value) => patch({ background_color: value })}
        />
      )}
    </div>
  );
}
function ColorField({
  label,
  value,
  swatches: colors,
  onChange,
}: {
  label: string;
  value: string;
  swatches: string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="color-field">
      <div className="field-label">
        <span>{label}</span>
        <input
          type="color"
          aria-label={label}
          value={value}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
        />
      </div>
      <div className="swatches">
        {colors.map((color) => (
          <button
            type="button"
            aria-label={`${label}: ${color}`}
            title={color}
            key={color}
            className={color.toLowerCase() === value.toLowerCase() ? 'swatch selected' : 'swatch'}
            style={{ '--swatch-color': color } as CSSProperties}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
    </div>
  );
}
function RankPreview({ config }: { config: RankCardConfig }) {
  const account = useEcosystemAccount();
  const username = account?.username?.trim() || helperText('Account');
  const avatar = account ? discordAvatarUrl(account) : null;
  const background = presetOptions.find(([id]) => id === config.background_preset);
  return (
    <div
      className="rank-preview"
      data-banner={background ? 'true' : undefined}
      style={{
        backgroundColor: config.background_color,
        fontFamily: config.font === 'system' ? 'system-ui' : config.font.replace('_', ' '),
      }}
    >
      {background && (
        <picture className="rank-preview-banner" aria-hidden="true">
          <source srcSet={background[2]} type="image/webp" />
          <img src={background[3]} alt="" />
        </picture>
      )}
      {background && <div className="rank-preview-overlay" style={{ opacity: config.overlay_opacity }} />}
      <div
        className="rank-avatar"
        style={{ borderColor: config.avatar_ring_color, borderWidth: config.avatar_ring_width }}
      >
        <EcosystemAccountAvatar src={avatar} initial={username.slice(0, 1).toUpperCase()} />
      </div>
      <div className="rank-content">
        <div className="rank-top">
          <strong style={{ color: config.text_color }}>{username}</strong>
          <div>
            <b style={{ color: config.primary_color }}>{helperText('Rank')} #17</b>
            <b style={{ color: config.text_color }}>{helperText('Level')} 8</b>
          </div>
        </div>
        <p style={{ color: config.primary_color }}>{account?.username ? `@${account.username}` : ''}</p>
        <div className="xp-meta">
          <span style={{ color: config.text_color }}>429 / 1337 {helperText('XP')}</span>
          <span style={{ color: config.text_color }}>32%</span>
        </div>
        <div className="xp-track">
          <i style={{ background: config.primary_color, width: '32%' }} />
        </div>
      </div>
    </div>
  );
}

export default App;
