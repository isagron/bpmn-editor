import type { CanvasEvent } from '@/events';
import type { ValidationViolation } from '@/model';
import type { CommandError } from './commandTypes';
import type { HostActions } from './elementActions';
import type { HostStates } from './elementStates';
import { followFieldLinks, type HostLinks } from './fieldLinks';
import { followAttachments } from './hostAttachments';
import { followHostFields, type HostFields } from './elementFields';

/**
 * Errors the host attaches to elements. They describe host data, so they stay out of the
 * undo timeline and the BPMN file.
 */
export interface HostErrors {
  active: ReadonlyMap<string, readonly string[]>;
  /** Errors of removed elements, restored when undo or redo brings the element back. */
  removed: ReadonlyMap<string, readonly string[]>;
  /** Errors of the whole workflow. */
  workflow?: readonly string[];
  /** Fields and field errors per element. */
  fields?: HostFields;
  /** Links from the inputs of each element to outputs of others. */
  links?: HostLinks;
  /** Custom actions per element. */
  actions?: HostActions;
  /** Custom states shown per element. */
  states?: HostStates;
}

export const NO_HOST_ERRORS: HostErrors = { active: new Map(), removed: new Map() };

export function checkHostErrors(id: string, errors: unknown, elementIds: ReadonlySet<string>): CommandError | null {
  if (!elementIds.has(id)) return { code: 'not_found', message: `No element with id "${id}".` };
  return checkMessages(errors, 'Element');
}

export function checkMessages(errors: unknown, subject = 'Workflow'): CommandError | null {
  if (!Array.isArray(errors) || errors.some((e) => typeof e !== 'string' || e.trim() === '')) {
    return { code: 'invalid_errors', message: `${subject} errors must be an array of non-empty messages.` };
  }
  return null;
}

/** Replaces the errors of the whole workflow. An empty list clears them. */
export function withWorkflowErrors(state: HostErrors, errors: readonly string[]): HostErrors {
  const current = state.workflow ?? [];
  if (current.length === errors.length && current.every((e, i) => e === errors[i])) return state;
  return { ...state, workflow: [...errors] };
}

/** Replaces the errors of one element. An empty list clears them. */
export function withElementErrors(state: HostErrors, id: string, errors: readonly string[]): HostErrors {
  const current = state.active.get(id) ?? [];
  if (current.length === errors.length && current.every((e, i) => e === errors[i])) return state;
  const active = new Map(state.active);
  if (errors.length === 0) active.delete(id);
  else active.set(id, [...errors]);
  return { ...state, active };
}

/** Keeps errors attached to their elements through id changes and removals. */
export function followHostErrors(state: HostErrors, events: readonly CanvasEvent[]): HostErrors {
  if (state.fields) {
    const fields = followHostFields(state.fields, events);
    if (fields !== state.fields) state = { ...state, fields };
  }
  if (state.links) {
    const links = followFieldLinks(state.links, events);
    if (links !== state.links) state = { ...state, links };
  }
  if (state.actions) {
    const actions = followAttachments(state.actions, events);
    if (actions !== state.actions) state = { ...state, actions };
  }
  if (state.states) {
    const states = followAttachments(state.states, events);
    if (states !== state.states) state = { ...state, states };
  }
  if (state.active.size === 0 && state.removed.size === 0) return state;
  const active = new Map(state.active);
  const removed = new Map(state.removed);
  let changed = false;
  for (const event of events) {
    if (event.type === 'element.idChanged') {
      const errors = active.get(event.detail.oldId);
      if (!errors) continue;
      active.delete(event.detail.oldId);
      active.set(event.detail.newId, errors);
      changed = true;
    } else if (event.type === 'element.removed') {
      const id = event.detail.element.id;
      const errors = active.get(id);
      if (!errors) continue;
      active.delete(id);
      removed.set(id, errors);
      changed = true;
    } else if (event.type === 'element.added') {
      const id = event.detail.element.id;
      const errors = removed.get(id);
      if (!errors) continue;
      removed.delete(id);
      // A new element can reuse an old id, so only history restores errors.
      if (event.cause === 'undo' || event.cause === 'redo') active.set(id, errors);
      changed = true;
    }
  }
  return changed ? { ...state, active, removed } : state;
}

export function hostViolations(state: HostErrors, elementIds: readonly string[]): ValidationViolation[] {
  const workflow = (state.workflow ?? []).map((message) => ({ ruleId: 'host' as const, message }));
  if (state.active.size === 0) return workflow;
  return [
    ...elementIds.flatMap((elementId) =>
      (state.active.get(elementId) ?? []).map((message) => ({ elementId, ruleId: 'host' as const, message })),
    ),
    ...workflow,
  ];
}
