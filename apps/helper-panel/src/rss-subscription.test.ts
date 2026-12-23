import { describe, expect, it } from 'vitest';
import type { RssSubscription } from './api';
import { rssSubscriptionFor } from './rss-subscription';

const row = (id: number, featureKey?: string) => ({ id, featureKey, feedUrl: `https://example.com/${id}` }) as RssSubscription;

describe('stored feed of a feature', () => {
  it('gives each feature its own row, in any order', () => {
    const rows = [row(1, 'social.podcasts'), row(2, 'social.rss')];
    for (const list of [rows, [...rows].reverse()]) {
      expect(rssSubscriptionFor('social.podcasts', list)?.id).toBe(1);
      expect(rssSubscriptionFor('social.rss', list)?.id).toBe(2);
    }
  });
  it('never lends the RSS row to Podcasts', () => {
    expect(rssSubscriptionFor('social.podcasts', [row(1, 'social.rss')])).toBeUndefined();
    expect(rssSubscriptionFor('social.podcasts', [row(1)])).toBeUndefined();
    expect(rssSubscriptionFor('social.rss', [row(1)])?.id).toBe(1);
  });
  it('finds nothing for other features', () => {
    expect(rssSubscriptionFor('social.youtube', [row(1)])).toBeUndefined();
    expect(rssSubscriptionFor(undefined, [row(1)])).toBeUndefined();
  });
});
