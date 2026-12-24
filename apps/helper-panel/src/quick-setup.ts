import type { Feature, FeatureConfig } from './api';
import { helperCopy } from './helper-copy';
import { helperText } from './i18n';

const PROTECTION_PROFILES: Record<string, { antispam: FeatureConfig; antiRaid: FeatureConfig }> = {
  monitor: {
    antispam: {
      floodCount: 8,
      windowSeconds: 10,
      duplicateLimit: 4,
      maxLinks: 8,
      deleteMessage: false,
      timeoutSeconds: 0,
      mentionLimit: 8,
      alertOnly: true,
    },
    antiRaid: {
      joinThreshold: 12,
      windowSeconds: 20,
      incidentMinutes: 10,
      verification: 'high',
      pauseInvites: true,
      alertOnly: true,
    },
  },
  balanced: {
    antispam: {
      floodCount: 6,
      windowSeconds: 10,
      duplicateLimit: 3,
      maxLinks: 5,
      deleteMessage: false,
      timeoutSeconds: 60,
      mentionLimit: 5,
      alertOnly: false,
    },
    antiRaid: {
      joinThreshold: 10,
      windowSeconds: 20,
      incidentMinutes: 10,
      verification: 'high',
      pauseInvites: true,
      alertOnly: true,
    },
  },
  strict: {
    antispam: {
      floodCount: 5,
      windowSeconds: 10,
      duplicateLimit: 2,
      maxLinks: 3,
      deleteMessage: true,
      timeoutSeconds: 300,
      mentionLimit: 4,
      alertOnly: false,
    },
    antiRaid: {
      joinThreshold: 8,
      windowSeconds: 20,
      incidentMinutes: 10,
      verification: 'high',
      pauseInvites: true,
      alertOnly: false,
    },
  },
};

// Profiles change thresholds only; exemptions and an existing alert channel are kept.
export function protectionProfileConfigs(
  profile: unknown,
  logChannel: unknown,
  current: { antiSpam: FeatureConfig; antiRaid: FeatureConfig },
): { antispam: FeatureConfig; antiRaid: FeatureConfig } {
  const selected =
    typeof profile === 'string' && Object.hasOwn(PROTECTION_PROFILES, profile)
      ? PROTECTION_PROFILES[profile]
      : PROTECTION_PROFILES.balanced;
  const channel = typeof logChannel === 'string' ? logChannel.trim() : '';
  return {
    antispam: {
      ...current.antiSpam,
      ...selected.antispam,
      logChannel: channel || String(current.antiSpam.logChannel ?? ''),
    },
    antiRaid: {
      ...current.antiRaid,
      ...selected.antiRaid,
      alertChannel: channel || String(current.antiRaid.alertChannel ?? ''),
    },
  };
}

// The two protection features are saved one after the other, so the second write can fail alone.
export function onlyAntiSpamSaved(written: readonly string[]): boolean {
  return written.includes('antiSpam') && !written.includes('antiRaid');
}

// At most five names each, because the server creates no more. Language names are not translated.
export const ROLE_STARTING_POINTS = {
  notifications: 'Announcements, Events, News',
  interests: 'Gaming, Music, Art, Movies',
  languages: 'English, Português, Español, Français',
};
export type RoleStartingPoint = keyof typeof ROLE_STARTING_POINTS;

// The list may have been filled in before the panel language changed.
function isStartingPointList(names: string): boolean {
  return Object.values(ROLE_STARTING_POINTS).some(
    (list) => names === list || Object.values(helperCopy[list] ?? {}).includes(names),
  );
}

// Role names for a starting point; names typed by the admin stay as they are.
export function startingPointRoleNames(id: RoleStartingPoint, current = ''): string {
  const names = current.trim();
  return !names || isStartingPointList(names) ? helperText(ROLE_STARTING_POINTS[id]) : current;
}

export function withDraftPatches<K extends string>(
  base: Record<K, FeatureConfig>,
  patches: Partial<Record<K, FeatureConfig>>,
): Record<K, FeatureConfig> {
  const result = {} as Record<K, FeatureConfig>;
  for (const key of Object.keys(base) as K[]) result[key] = { ...base[key], ...(patches[key] ?? {}) };
  return result;
}

export function roleStepLocked(
  features: ReadonlyArray<Pick<Feature, 'key' | 'premium_required' | 'premium_unlocked'>>,
): boolean {
  const feature = features.find((item) => item.key === 'community.role_panels');
  return Boolean(feature?.premium_required && !feature.premium_unlocked);
}

// A failed read only blocks the step that needs it.
export function stepDefaultsStatus(
  step: string,
  load: { loading: boolean; failed: readonly string[] },
): 'loading' | 'ready' | 'error' {
  if (load.loading) return 'loading';
  const needs = step === 'protection' ? ['antiSpam', 'antiRaid'] : [step];
  return needs.some((name) => load.failed.includes(name)) ? 'error' : 'ready';
}
