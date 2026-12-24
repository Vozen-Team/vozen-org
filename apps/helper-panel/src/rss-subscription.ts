import type { RssSubscription } from './api';

/** RSS alerts and Podcasts have one stored feed each; a row without an owner belongs to RSS alerts. */
export function rssSubscriptionFor(featureKey: string | undefined, subscriptions: readonly RssSubscription[]): RssSubscription | undefined {
  return subscriptions.find((subscription) => (subscription.featureKey ?? 'social.rss') === featureKey);
}
