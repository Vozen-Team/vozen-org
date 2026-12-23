import type { FeatureDetail } from './api';
import { helperText } from './i18n';
import { PLAN_UNAVAILABLE } from './premium-plan';
import { errorText } from './settings-error';

type DiscordApply = FeatureDetail['discordApply'];

/** A publication that Discord refused can be tried again, except where trying again gives the same answer. */
export function publicationNeedsRepair(apply: DiscordApply, health?: string): boolean {
  if (apply?.applied === false) {
    if (/_quota_(reached|exceeded)$/.test(apply.code ?? '')) return false;
    if (apply.code !== 'role_panel_ambiguous') return true;
  }
  return Boolean(health) && health !== 'ready';
}

/** A role panel that did not reach Discord can be sent again from the stored settings, except over the plan limit. */
export function rolePanelCanBeSentAgain(apply: DiscordApply): boolean {
  return apply?.code === 'role_panel_publish_failed' || apply?.code === PLAN_UNAVAILABLE;
}

/** What to tell the admin about the part of a save that happens in Discord. Undefined when it went well. */
export function publicationText(apply: DiscordApply): string | undefined {
  if (apply?.warning === 'ticket_panel_old_panel_not_deleted')
    return helperText('The new ticket panel is published, but the old one could not be deleted. Delete the old panel directly in Discord.');
  if (apply?.applied !== false) return undefined;
  if (apply.code === 'role_panel_ambiguous')
    return helperText('Settings saved. No role panel was changed in Discord because it is not clear which one this form is for. In the Published tab, choose Edit on the panel you want to change.');
  if (apply.code === 'role_panel_quota_exceeded' || apply.code === PLAN_UNAVAILABLE) return errorText(apply.code);
  if (apply.code === 'ticket_panel_quota_reached')
    return helperText('Settings saved, but the new ticket panel was not published: this server already has as many ticket panels as its plan allows. Delete an old panel in Discord, then change any setting here to publish again.');
  return helperText('Settings saved, but the Discord publication could not be updated. Check the channel and Helper permissions before repairing the publication.');
}
