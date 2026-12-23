import type { RolePanelRecord } from './api';

// Remembered instead of a message when the admin asks for one more panel.
export const NEW_ROLE_PANEL = 'new';

export type RolePanelTarget = { action: 'create' } | { action: 'update'; messageId: string } | { action: 'ambiguous' };

// Which Discord message the role panel form controls. When that is not certain, touch none: the update could
// overwrite a panel created by /rolepanel, or the one that is left after the panel in the form was deleted.
export function rolePanelTarget(panels: RolePanelRecord[], remembered: string | null, form?: { title: string; roleIds: string[] }): RolePanelTarget {
  if (remembered && panels.some(panel => panel.message_id === remembered)) return { action: 'update', messageId: remembered };
  if (panels.length === 0 || remembered === NEW_ROLE_PANEL) return { action: 'create' };
  const inForm = (panel: RolePanelRecord) => !form || panel.title === form.title || Boolean(panel.role_ids?.some(id => form.roleIds.includes(id)));
  if (panels.length === 1 && !remembered && inForm(panels[0])) return { action: 'update', messageId: panels[0].message_id };
  return { action: 'ambiguous' };
}
