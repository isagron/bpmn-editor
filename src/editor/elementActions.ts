import type { CanvasEvent } from '@/events';
import {
  checkElementActions,
  resolveElementActions,
  type ElementAction,
  type ResolvedElementAction,
} from '@/palette/elementActions';
import type { CommandError } from './commandTypes';
import type { HostAttachments } from './hostAttachments';

type Actions = readonly ResolvedElementAction[];

/** Custom actions the host sets per element. Same lifecycle as host errors. */
export type HostActions = HostAttachments<Actions>;

export const NO_HOST_ACTIONS: HostActions = { active: new Map(), removed: new Map() };
const NO_ACTIONS: Actions = [];

/** Actions declared on palette entries, by hostRef. */
export type PaletteActions = ReadonlyMap<string, Actions>;

export function paletteActionsOf(elements: readonly { hostRef?: string; actions?: ElementAction[] }[]): PaletteActions {
  const map = new Map<string, Actions>();
  for (const { hostRef, actions } of elements) {
    // A `paletteConfig` prop reaches the first render before it is validated.
    if (!hostRef || actions === undefined || checkElementActions(actions, '').length > 0) continue;
    if (actions.length > 0) map.set(hostRef, resolveElementActions(actions));
  }
  return map;
}

export function checkElementActionsCommand(id: string, exists: boolean, actions: unknown): CommandError | null {
  if (!exists) return { code: 'not_found', message: `No element with id "${id}".` };
  if (actions === null) return null;
  const problem = checkElementActions(actions, 'actions')[0];
  return problem ? { code: 'invalid_actions', message: `${problem.path}: ${problem.message}` } : null;
}

/** Replaces the actions of one element. Null returns it to the actions of its palette entry. */
export function withElementActions(state: HostActions, id: string, actions: readonly ElementAction[] | null): HostActions {
  const current = state.active.get(id);
  const next = actions === null ? undefined : resolveElementActions(actions);
  if (JSON.stringify(current) === JSON.stringify(next)) return state;
  const active = new Map(state.active);
  if (next) active.set(id, next);
  else active.delete(id);
  return { ...state, active };
}

/** The id an element has after `events`, following its id changes. */
export function currentIdOf(id: string, events: readonly CanvasEvent[]): string {
  for (const event of events) {
    if (event.type === 'element.idChanged' && event.detail.oldId === id) id = event.detail.newId;
  }
  return id;
}

/** The custom actions an element shows. */
export function actionsOf(
  owner: { id: string; data: { hostRef?: string } },
  palette: PaletteActions,
  state: HostActions,
): Actions {
  const hostRef = owner.data.hostRef;
  return state.active.get(owner.id) ?? (hostRef ? palette.get(hostRef) : undefined) ?? NO_ACTIONS;
}

/** One row of the Actions section in the Add element form. */
export interface ActionDraft {
  key: number;
  label: string;
  id: string;
  icon: string;
}

export interface ActionDraftError {
  field: 'label' | 'id';
  message: string;
}

/** Inline errors of the form rows, by row key. */
export function checkActionDrafts(drafts: readonly ActionDraft[]): Map<number, ActionDraftError> {
  const errors = new Map<number, ActionDraftError>();
  const seen = new Set<string>();
  for (const draft of drafts) {
    const label = draft.label.trim();
    const id = draft.id.trim();
    if (!label) {
      errors.set(draft.key, { field: 'label', message: 'Enter a label for this action.' });
      continue;
    }
    const effective = id || label;
    if (seen.has(effective)) {
      errors.set(draft.key, {
        field: id ? 'id' : 'label',
        message: id ? `Another action already uses the id "${id}".` : 'Another action uses this label. Enter a different id.',
      });
    }
    seen.add(effective);
  }
  return errors;
}

export function draftsToActions(drafts: readonly ActionDraft[]): ElementAction[] {
  return drafts.map(({ label, id, icon }) => ({
    ...(id.trim() ? { id: id.trim() } : {}),
    label: label.trim(),
    icon,
  }));
}
