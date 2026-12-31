import type { CanvasEvent } from '@/events';
import type { CommandError } from './commandTypes';
import type { HostAttachments } from './hostAttachments';

export type CanvasMode = 'editor' | 'execution';

export type WorkflowExecutionState = 'inProgress' | 'paused' | 'completed' | 'failed' | 'terminated';

export type ElementExecutionState = 'inProgress' | 'waiting' | 'completed' | 'failed';

export const CANVAS_MODES: readonly CanvasMode[] = ['editor', 'execution'];

export const WORKFLOW_EXECUTION_STATES: readonly WorkflowExecutionState[] = [
  'inProgress',
  'paused',
  'completed',
  'failed',
  'terminated',
];

export const ELEMENT_EXECUTION_STATES: readonly ElementExecutionState[] = [
  'inProgress',
  'waiting',
  'completed',
  'failed',
];

export const WORKFLOW_STATE_LABELS: Record<WorkflowExecutionState, string> = {
  inProgress: 'In progress',
  paused: 'Paused',
  completed: 'Completed',
  failed: 'Failed',
  terminated: 'Terminated',
};

export const ELEMENT_STATE_LABELS: Record<ElementExecutionState, string> = {
  inProgress: 'In progress',
  waiting: 'Waiting',
  completed: 'Completed',
  failed: 'Failed',
};

/** Workflow progress the host reports for the whole diagram. */
export interface WorkflowExecution {
  state: WorkflowExecutionState;
  /** Display text. Omitted values use the default label of `state`. */
  label?: string;
}

/** Progress of one element. Omitted fields are unset. */
export interface ElementExecution {
  state?: ElementExecutionState | null;
  iteration?: number | null;
  retry?: number | null;
}

/** Runtime visualization the host has set on one editor instance. */
export interface ExecutionOverlay {
  workflow: WorkflowExecution | null;
  elements: Record<string, ElementExecution>;
  path: string[];
}

interface PathAttachments {
  active: ReadonlySet<string>;
  removed: ReadonlySet<string>;
}

/** Overlay stored on the editor, including data hidden with a removed element or flow. */
export interface ExecutionStore {
  workflow: WorkflowExecution | null;
  elements: HostAttachments<ElementExecution>;
  path: PathAttachments;
}

export const EMPTY_EXECUTION_STORE: ExecutionStore = {
  workflow: null,
  elements: { active: new Map(), removed: new Map() },
  path: { active: new Set(), removed: new Set() },
};

export const EMPTY_EXECUTION_OVERLAY: ExecutionOverlay = {
  workflow: null,
  elements: {},
  path: [],
};

const invalid = (message: string): CommandError => ({ code: 'invalid_execution', message });
const missing = (kind: 'element' | 'connection', id: string): CommandError => ({
  code: 'not_found',
  message: `No ${kind} with id "${id}".`,
});

export function isCanvasMode(value: unknown): value is CanvasMode {
  return value === 'editor' || value === 'execution';
}

export function isWorkflowExecutionState(value: unknown): value is WorkflowExecutionState {
  return typeof value === 'string' && (WORKFLOW_EXECUTION_STATES as readonly string[]).includes(value);
}

export function isElementExecutionState(value: unknown): value is ElementExecutionState {
  return typeof value === 'string' && (ELEMENT_EXECUTION_STATES as readonly string[]).includes(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmptyElement(value: ElementExecution): boolean {
  return value.state == null && value.iteration == null && value.retry == null;
}

/** Iteration badge is shown from 2. Missing, 0 and 1 show nothing. */
export function shownIteration(value: ElementExecution | undefined): number | null {
  return value?.iteration != null && value.iteration >= 2 ? value.iteration : null;
}

/** Retry badge is shown from 1. Missing and 0 show nothing. */
export function shownRetry(value: ElementExecution | undefined): number | null {
  return value?.retry != null && value.retry >= 1 ? value.retry : null;
}

export function workflowLabel(workflow: WorkflowExecution): string {
  return workflow.label ?? WORKFLOW_STATE_LABELS[workflow.state];
}

export function checkCanvasMode(mode: unknown): CommandError | null {
  if (!isCanvasMode(mode)) return invalid('Mode must be "editor" or "execution".');
  return null;
}

export function parseWorkflowExecution(value: unknown): { ok: true; value: WorkflowExecution | null } | { ok: false; error: CommandError } {
  if (value === null) return { ok: true, value: null };
  if (!isPlainObject(value)) return { ok: false, error: invalid('Workflow execution must be an object or null.') };
  if (!isWorkflowExecutionState(value.state)) {
    return { ok: false, error: invalid('Workflow state must be inProgress, paused, completed, failed or terminated.') };
  }
  if (value.label !== undefined && value.label !== null) {
    if (typeof value.label !== 'string' || value.label.trim() === '') {
      return { ok: false, error: invalid('Workflow label must be a non-empty string.') };
    }
    return { ok: true, value: { state: value.state, label: value.label } };
  }
  return { ok: true, value: { state: value.state } };
}

export function parseElementExecution(value: unknown): { ok: true; value: ElementExecution | null } | { ok: false; error: CommandError } {
  if (value === null) return { ok: true, value: null };
  if (!isPlainObject(value)) return { ok: false, error: invalid('Element execution must be an object or null.') };
  const next: ElementExecution = {};
  if (value.state !== undefined && value.state !== null) {
    if (!isElementExecutionState(value.state)) {
      return { ok: false, error: invalid('Element state must be inProgress, waiting, completed or failed.') };
    }
    next.state = value.state;
  }
  if (value.iteration !== undefined && value.iteration !== null) {
    if (!isCount(value.iteration)) return { ok: false, error: invalid('Iteration must be a whole number, 0 or greater.') };
    next.iteration = value.iteration;
  }
  if (value.retry !== undefined && value.retry !== null) {
    if (!isCount(value.retry)) return { ok: false, error: invalid('Retry must be a whole number, 0 or greater.') };
    next.retry = value.retry;
  }
  return { ok: true, value: isEmptyElement(next) ? null : next };
}

export function checkElementExecution(
  id: string,
  exists: boolean,
  value: unknown,
): { ok: true; value: ElementExecution | null } | { ok: false; error: CommandError } {
  if (!exists) return { ok: false, error: missing('element', id) };
  return parseElementExecution(value);
}

export function checkConnectionOnPath(id: string, exists: boolean, onPath: unknown): CommandError | null {
  if (!exists) return missing('connection', id);
  if (typeof onPath !== 'boolean') return invalid('Path mark must be true or false.');
  return null;
}

export function parseExecutionOverlay(
  value: unknown,
  elementIds: ReadonlySet<string>,
  connectionIds: ReadonlySet<string>,
): { ok: true; value: ExecutionOverlay | null } | { ok: false; error: CommandError } {
  if (value === null) return { ok: true, value: null };
  if (!isPlainObject(value)) return { ok: false, error: invalid('Execution overlay must be an object or null.') };

  const workflow = parseWorkflowExecution(value.workflow === undefined ? null : value.workflow);
  if (!workflow.ok) return workflow;

  if (value.elements !== undefined && value.elements !== null && !isPlainObject(value.elements)) {
    return { ok: false, error: invalid('Overlay elements must be an object.') };
  }
  const elements: Record<string, ElementExecution> = {};
  for (const [id, entry] of Object.entries((value.elements as Record<string, unknown> | undefined) ?? {})) {
    if (!elementIds.has(id)) return { ok: false, error: missing('element', id) };
    const parsed = parseElementExecution(entry);
    if (!parsed.ok) return parsed;
    if (parsed.value) elements[id] = parsed.value;
  }

  if (value.path !== undefined && value.path !== null && !Array.isArray(value.path)) {
    return { ok: false, error: invalid('Overlay path must be an array of sequence flow ids.') };
  }
  const path: string[] = [];
  const seen = new Set<string>();
  for (const id of (value.path as unknown[] | undefined) ?? []) {
    if (typeof id !== 'string' || id.trim() === '') {
      return { ok: false, error: invalid('Each path entry must be a sequence flow id.') };
    }
    if (!connectionIds.has(id)) return { ok: false, error: missing('connection', id) };
    if (!seen.has(id)) {
      seen.add(id);
      path.push(id);
    }
  }

  return { ok: true, value: { workflow: workflow.value, elements, path } };
}

function sameWorkflow(a: WorkflowExecution | null, b: WorkflowExecution | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.state === b.state && a.label === b.label;
}

function sameElement(a: ElementExecution | undefined, b: ElementExecution | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.state === b.state && a.iteration === b.iteration && a.retry === b.retry;
}

export function withWorkflowExecution(store: ExecutionStore, value: WorkflowExecution | null): ExecutionStore {
  if (sameWorkflow(store.workflow, value)) return store;
  return { ...store, workflow: value };
}

export function withElementExecution(store: ExecutionStore, id: string, value: ElementExecution | null): ExecutionStore {
  const current = store.elements.active.get(id);
  if (sameElement(current, value)) return store;
  const active = new Map(store.elements.active);
  if (value) active.set(id, value);
  else active.delete(id);
  return { ...store, elements: { ...store.elements, active } };
}

export function withConnectionOnPath(store: ExecutionStore, id: string, onPath: boolean): ExecutionStore {
  const shown = store.path.active.has(id);
  if (shown === onPath) return store;
  const active = new Set(store.path.active);
  if (onPath) active.add(id);
  else active.delete(id);
  return { ...store, path: { ...store.path, active } };
}

export function overlayFromStore(store: ExecutionStore): ExecutionOverlay {
  const elements: Record<string, ElementExecution> = {};
  for (const [id, value] of store.elements.active) elements[id] = { ...value };
  return {
    workflow: store.workflow ? { ...store.workflow } : null,
    elements,
    path: [...store.path.active],
  };
}

export function storeFromOverlay(overlay: ExecutionOverlay | null): ExecutionStore {
  if (!overlay) return EMPTY_EXECUTION_STORE;
  const active = new Map<string, ElementExecution>();
  for (const [id, value] of Object.entries(overlay.elements)) active.set(id, { ...value });
  return {
    workflow: overlay.workflow ? { ...overlay.workflow } : null,
    elements: { active, removed: new Map() },
    path: { active: new Set(overlay.path), removed: new Set() },
  };
}

function followElements(
  state: HostAttachments<ElementExecution>,
  events: readonly CanvasEvent[],
): HostAttachments<ElementExecution> {
  if (state.active.size === 0 && state.removed.size === 0) return state;
  const active = new Map(state.active);
  const removed = new Map(state.removed);
  let changed = false;
  for (const event of events) {
    if (event.type === 'element.idChanged') {
      const entry = active.get(event.detail.oldId);
      if (!entry) continue;
      active.delete(event.detail.oldId);
      active.set(event.detail.newId, entry);
      changed = true;
    } else if (event.type === 'element.removed') {
      const id = event.detail.element.id;
      const entry = active.get(id);
      if (!entry) continue;
      active.delete(id);
      removed.set(id, entry);
      changed = true;
    } else if (event.type === 'element.added') {
      const id = event.detail.element.id;
      const entry = removed.get(id);
      if (!entry) continue;
      removed.delete(id);
      if (event.cause === 'undo' || event.cause === 'redo') active.set(id, entry);
      changed = true;
    }
  }
  return changed ? { active, removed } : state;
}

function followPath(state: PathAttachments, events: readonly CanvasEvent[]): PathAttachments {
  if (state.active.size === 0 && state.removed.size === 0) return state;
  const active = new Set(state.active);
  const removed = new Set(state.removed);
  let changed = false;
  for (const event of events) {
    if (event.type === 'connection.idChanged') {
      if (!active.has(event.detail.oldId)) continue;
      active.delete(event.detail.oldId);
      active.add(event.detail.newId);
      changed = true;
    } else if (event.type === 'connection.removed') {
      const id = event.detail.connection.id;
      if (!active.has(id)) continue;
      active.delete(id);
      removed.add(id);
      changed = true;
    } else if (event.type === 'connection.added') {
      const id = event.detail.connection.id;
      if (!removed.has(id)) continue;
      removed.delete(id);
      if (event.cause === 'undo' || event.cause === 'redo') active.add(id);
      changed = true;
    }
  }
  return changed ? { active, removed } : state;
}

/** Keeps overlay data on its elements and flows through id changes and removals. */
export function followExecutionStore(store: ExecutionStore, events: readonly CanvasEvent[]): ExecutionStore {
  if (events.some((event) => event.type === 'diagram.replaced')) return EMPTY_EXECUTION_STORE;
  const elements = followElements(store.elements, events);
  const path = followPath(store.path, events);
  if (elements === store.elements && path === store.path) return store;
  return { ...store, elements, path };
}

export function readOnlyError(): CommandError {
  return { code: 'read_only', message: 'The diagram cannot be changed in execution mode.' };
}
