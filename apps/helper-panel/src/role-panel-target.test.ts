import { describe, expect, it } from 'vitest';
import type { RolePanelRecord } from './api';
import { NEW_ROLE_PANEL, rolePanelTarget } from './role-panel-target';

const panel = (message_id: string): RolePanelRecord => ({ message_id });

describe('role panel target', () => {
  it('updates the remembered panel among several', () => {
    expect(rolePanelTarget([panel('100'), panel('200'), panel('300')], '200')).toEqual({ action: 'update', messageId: '200' });
  });
  it('creates another panel when a new one was asked for', () => {
    expect(rolePanelTarget([panel('100')], NEW_ROLE_PANEL)).toEqual({ action: 'create' });
    expect(rolePanelTarget([panel('100'), panel('200')], NEW_ROLE_PANEL)).toEqual({ action: 'create' });
  });
  it('creates a panel when none exists', () => {
    expect(rolePanelTarget([], null)).toEqual({ action: 'create' });
  });
  it('updates the only panel when none is remembered', () => {
    expect(rolePanelTarget([panel('100')], null)).toEqual({ action: 'update', messageId: '100' });
  });
  it('touches no panel when the remembered one is gone and another one is left', () => {
    expect(rolePanelTarget([panel('200')], '100')).toEqual({ action: 'ambiguous' });
  });
  it('creates a panel when the remembered one is gone and none is left', () => {
    expect(rolePanelTarget([], '100')).toEqual({ action: 'create' });
  });
  it.each([
    ['the same title', { title: 'Games', roleIds: ['32'] }, 'update'],
    ['a role in common', { title: 'Play', roleIds: ['30', '31'] }, 'update'],
    ['neither its title nor a role', { title: 'Events', roleIds: ['32'] }, 'ambiguous'],
  ])('checks that the only panel is the one in the form: %s', (_name, form, action) => {
    const only = { message_id: '100', title: 'Games', role_ids: ['31'] };
    expect(rolePanelTarget([only], null, form)).toEqual(action === 'update' ? { action, messageId: '100' } : { action });
  });
  it('touches no panel when several exist and none is remembered', () => {
    expect(rolePanelTarget([panel('100'), panel('200')], null)).toEqual({ action: 'ambiguous' });
  });
  it('touches no panel when the remembered one is not among several', () => {
    expect(rolePanelTarget([panel('100'), panel('200')], '300')).toEqual({ action: 'ambiguous' });
  });
});
