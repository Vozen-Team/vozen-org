import type { Feature } from './api';

export const PLAN_UNAVAILABLE = 'premium_unavailable';

/** The plan could not be read. That is not the same as a server without Premium, so nothing may be offered for sale. */
export function planUnknown(feature?: Pick<Feature, 'premium_required' | 'premium_unlocked' | 'issues'>): boolean {
  return Boolean(feature?.premium_required && !feature.premium_unlocked && feature.issues?.some((issue) => issue.code === PLAN_UNAVAILABLE));
}
