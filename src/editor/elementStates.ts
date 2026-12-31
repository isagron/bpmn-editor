import { isValidColorValue } from '@/palette/colors';
import { isSupportedActionIcon } from '@/palette/elementActions';
import type { CommandError } from './commandTypes';
import type { HostAttachments } from './hostAttachments';

/** A host-defined state, such as "deprecated", that can be shown as a badge on elements. */
export interface ElementState {
  /** Identifier used in `addElementState` and `removeElementState`, unique in the list. */
  id: string;
  /** Tooltip and accessible name of the badge. */
  label: string;
  /** A palette icon name, an action icon name such as `Archive`, `custom:<iconId>`, or SVG markup. */
  icon: string;
  /** Optional color of the icon: a design token such as `danger` or a hex value. */
  color?: string;
}

/** Declared states by id, in declaration order. */
export type StateCatalog = ReadonlyMap<string, ElementState>;

/** Ids of the states shown on each element. */
export type HostStates = HostAttachments<ReadonlySet<string>>;

export const NO_HOST_STATES: HostStates = { active: new Map(), removed: new Map() };

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/** Drops incomplete states, unsupported icons and repeated ids, and leaves out invalid colors. */
export function resolveElementStates(states?: readonly ElementState[]): StateCatalog {
  const catalog = new Map<string, ElementState>();
  if (states === undefined || states === null) return catalog;
  if (!Array.isArray(states)) {
    console.warn('[bpmn-editor] elementStates: must be an array.');
    return catalog;
  }
  states.forEach((state, index) => {
    const warn = (message: string) => console.warn(`[bpmn-editor] elementStates[${index}]: skipped because ${message}`);
    if (!isText(state?.id) || !isText(state.label) || !isText(state.icon)) warn('"id", "label" and "icon" are required.');
    else if (!isSupportedActionIcon(state.icon)) warn('the icon is not supported.');
    else if (catalog.has(state.id)) warn(`id "${state.id}" is already used.`);
    else {
      const entry: ElementState = { id: state.id, label: state.label, icon: state.icon };
      if (state.color !== undefined && state.color !== null) {
        if (typeof state.color === 'string' && isValidColorValue(state.color)) entry.color = state.color;
        else console.warn(`[bpmn-editor] elementStates[${index}]: the color is not supported, so the default is used.`);
      }
      catalog.set(state.id, entry);
    }
  });
  return catalog;
}

export function checkElementStateCommand(id: string, exists: boolean, stateId: unknown, catalog: StateCatalog): CommandError | null {
  if (!exists) return { code: 'not_found', message: `No element with id "${id}".` };
  if (typeof stateId !== 'string' || !catalog.has(stateId)) {
    return { code: 'unknown_state', message: `State "${String(stateId)}" is not declared in elementStates.` };
  }
  return null;
}

export function withElementState(state: HostStates, id: string, stateId: string, shown: boolean): HostStates {
  const current = state.active.get(id);
  if ((current?.has(stateId) ?? false) === shown) return state;
  const next = new Set(current);
  if (shown) next.add(stateId);
  else next.delete(stateId);
  const active = new Map(state.active);
  if (next.size > 0) active.set(id, next);
  else active.delete(id);
  return { ...state, active };
}

/** The states an element shows, in declaration order. */
export function statesOf(id: string, catalog: StateCatalog, state: HostStates): ElementState[] {
  const shown = state.active.get(id);
  return shown ? [...catalog.values()].filter((s) => shown.has(s.id)) : [];
}
