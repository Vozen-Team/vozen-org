import { afterEach, expect, it } from 'vitest';
import { setHelperLocale } from './i18n';
import { publicationNeedsRepair, publicationText, rolePanelCanBeSentAgain } from './publication';

afterEach(() => { setHelperLocale('en'); });

it.each([
  [undefined, undefined, false],
  [undefined, 'ready', false],
  [undefined, 'degraded', true],
  [null, 'ready', false],
  [{ applied: true }, 'ready', false],
  [{ applied: false, code: 'ticket_panel_publish_failed' }, 'ready', true],
  [{ applied: false, code: 'role_panel_publish_failed' }, undefined, true],
  [{ applied: false }, 'ready', true],
  [{ applied: false, code: 'ticket_panel_quota_reached' }, 'degraded', false],
  [{ applied: false, code: 'role_panel_quota_exceeded' }, 'ready', false],
  [{ applied: false, code: 'premium_unavailable' }, 'ready', true],
  [{ applied: false, code: 'role_panel_ambiguous' }, 'ready', false],
  [{ applied: false, code: 'role_panel_ambiguous' }, 'degraded', true],
])('offers a repair only when it can help: %o, health %s', (apply, health, expected) => {
  expect(publicationNeedsRepair(apply, health)).toBe(expected);
});

it.each([
  [undefined, false],
  [{ applied: false, code: 'role_panel_publish_failed' }, true],
  [{ applied: false, code: 'premium_unavailable' }, true],
  [{ applied: false, code: 'role_panel_quota_exceeded' }, false],
  [{ applied: false, code: 'role_panel_repair_failed' }, false],
])('sends a role panel again only when it never reached Discord: %o', (apply, expected) => {
  expect(rolePanelCanBeSentAgain(apply)).toBe(expected);
});

it('says nothing when Discord took the publication or there was none', () => {
  expect(publicationText(null)).toBeUndefined();
  expect(publicationText(undefined)).toBeUndefined();
  expect(publicationText({ applied: true, channelId: '20', messageId: '30' })).toBeUndefined();
});

it.each([
  [{ applied: false, code: 'ticket_panel_quota_reached' }, 'this server already has as many ticket panels as its plan allows.'],
  [{ applied: true, warning: 'ticket_panel_old_panel_not_deleted' }, 'The new ticket panel is published, but the old one could not be deleted.'],
  [{ applied: false, code: 'role_panel_quota_exceeded' }, 'You have reached the limit of your plan.'],
  [{ applied: false, code: 'premium_unavailable' }, 'Could not check the plan of this server.'],
  [{ applied: false, code: 'ticket_panel_publish_failed' }, 'the Discord publication could not be updated.'],
  [{ applied: false }, 'the Discord publication could not be updated.'],
])('explains %o in every language', (apply, english) => {
  expect(publicationText(apply)).toContain(english);
  for (const locale of ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko']) {
    setHelperLocale(locale);
    expect(publicationText(apply), locale).toBeTruthy();
    expect(publicationText(apply), locale).not.toContain(english);
  }
});
