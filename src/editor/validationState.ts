import { createTransactionId, type CanvasEvent, type CanvasEventCause } from '@/events';
import type { FieldRef, ValidationRuleId, ValidationViolation } from '@/model';

export interface ValidationError {
  ruleId: ValidationRuleId;
  message: string;
  source: 'editor' | 'host';
  /** The input or output field this error is about, for errors from `setFieldErrors`. */
  field?: FieldRef;
}

export interface ValidationState {
  valid: boolean;
  errors: ValidationError[];
}

/** Validation state of a diagram. */
export interface DiagramValidation {
  /** True when `elements` holds every element of the diagram. */
  full: boolean;
  /**
   * `valid` is true only when neither the workflow nor any element has errors.
   * `errors` holds the errors that belong to no single element.
   */
  workflow: ValidationState;
  elements: Record<string, ValidationState>;
}

/** One change to the diagram, with the validation state after it. */
export interface ChangeNotification {
  transactionId: string;
  cause: CanvasEventCause;
  /** Empty when only host errors, the validation configuration or the palette changed. */
  events: CanvasEvent[];
  /**
   * Elements the events refer to and elements whose state changed. Removed elements are
   * left out. After a new diagram or an import every element is included.
   */
  validation: DiagramValidation;
}

export type ChangeHandler = (change: ChangeNotification) => void;

interface Flow {
  id: string;
  source: string;
  target: string;
}

/** Full state. Violations that name no element of the diagram belong to the workflow. */
export function buildValidation(
  violations: readonly ValidationViolation[],
  elementIds: readonly string[],
): DiagramValidation {
  const elements: Record<string, ValidationState> = {};
  for (const id of elementIds) elements[id] = { valid: true, errors: [] };
  const workflow: ValidationState = { valid: violations.length === 0, errors: [] };
  for (const { elementId, ruleId, message, field } of violations) {
    const error: ValidationError = { ruleId, message, source: ruleId === 'host' ? 'host' : 'editor' };
    if (field) error.field = { ...field };
    const state = elementId !== undefined && Object.prototype.hasOwnProperty.call(elements, elementId)
      ? elements[elementId]
      : undefined;
    if (state) {
      state.valid = false;
      state.errors.push(error);
    } else {
      workflow.errors.push(error);
    }
  }
  return { full: true, workflow, elements };
}

export function sameState(a: ValidationState | undefined, b: ValidationState | undefined): boolean {
  if (!a || !b) return a === b;
  return (
    a.valid === b.valid &&
    a.errors.length === b.errors.length &&
    a.errors.every((e, i) => e.ruleId === b.errors[i].ruleId &&
        e.message === b.errors[i].message &&
        e.field?.direction === b.errors[i].field?.direction &&
        e.field?.name === b.errors[i].field?.name,
    )
  );
}

export function sameValidation(a: DiagramValidation, b: DiagramValidation): boolean {
  const ids = Object.keys(a.elements);
  return (
    sameState(a.workflow, b.workflow) &&
    ids.length === Object.keys(b.elements).length &&
    ids.every((id) => sameState(a.elements[id], b.elements[id]))
  );
}

function referencedElements(events: readonly CanvasEvent[], flows: readonly Flow[]): Set<string> {
  const ids = new Set<string>();
  const add = (id: string | undefined) => {
    if (id !== undefined) ids.add(id);
  };
  const addFlow = (id: string) => {
    const flow = flows.find((f) => f.id === id);
    if (flow) {
      add(flow.source);
      add(flow.target);
    }
  };
  for (const event of events) {
    switch (event.type) {
      case 'element.added':
        add(event.detail.element.id);
        break;
      case 'element.idChanged':
        add(event.detail.newId);
        break;
      case 'element.moved':
      case 'element.fieldClicked':
      case 'element.propertiesChanged':
        add(event.detail.elementId);
        break;
      case 'action.triggered':
        add(event.detail.elementId);
        break;
      case 'element.parentChanged':
        add(event.detail.elementId);
        add(event.detail.previousParentId);
        add(event.detail.nextParentId);
        break;
      case 'connection.added':
      case 'connection.removed':
        add(event.detail.source?.element.id);
        add(event.detail.target?.element.id);
        break;
      case 'connection.idChanged':
        addFlow(event.detail.newId);
        break;
      case 'connection.propertiesChanged':
        addFlow(event.detail.connectionId);
        break;
      case 'selection.changed':
        event.detail.elementIds.forEach(add);
        break;
      case 'history.undo':
      case 'history.redo':
        event.detail.entries.forEach((entry) => add(entry.elementId));
        break;
      default:
        break;
    }
  }
  return ids;
}

/** The part of `next` that a notification for `events` carries. */
export function validationDelta(
  previous: DiagramValidation,
  next: DiagramValidation,
  events: readonly CanvasEvent[],
  flows: readonly Flow[],
): DiagramValidation {
  if (events.some((e) => e.type === 'diagram.replaced')) return next;
  const referenced = referencedElements(events, flows);
  const elements: Record<string, ValidationState> = {};
  for (const [id, state] of Object.entries(next.elements)) {
    if (referenced.has(id) || !sameState(previous.elements[id], state)) elements[id] = state;
  }
  return { full: false, workflow: next.workflow, elements };
}

interface PendingChange {
  transactionId: string;
  cause: CanvasEventCause;
  events: CanvasEvent[];
  previous: DiagramValidation;
  next: DiagramValidation;
  flows: readonly Flow[];
}

/** Collects changes in order and delivers one notification per transaction. */
export function createChangeQueue(initial: () => DiagramValidation) {
  const handlers = new Set<ChangeHandler>();
  let pending: PendingChange[] = [];
  let last: DiagramValidation | null = null;

  const current = () => (last ??= initial());

  function deliver(batch: PendingChange[]) {
    if (handlers.size === 0) return;
    for (const change of batch) {
      const notification: ChangeNotification = {
        transactionId: change.transactionId,
        cause: change.cause,
        events: change.events,
        validation: structuredClone(validationDelta(change.previous, change.next, change.events, change.flows)),
      };
      for (const handler of [...handlers]) {
        try {
          handler(notification);
        } catch (err) {
          console.error('[canvas-events] change handler failed', err);
        }
      }
    }
  }

  return {
    subscribe(handler: ChangeHandler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    /** The state after the latest queued change. */
    current,
    /** Remembers the starting state before the first change. */
    init() {
      current();
    },
    /**
     * Queues events of one transaction. Events of a transaction that is still queued join it.
     * `next` is the state after the change, or null when the events change nothing.
     */
    push(
      events: CanvasEvent[],
      next: DiagramValidation | null,
      flows: readonly Flow[] = [],
      context?: { transactionId: string; cause: CanvasEventCause },
    ) {
      const transactionId = events[0]?.transactionId ?? context?.transactionId ?? createTransactionId();
      const cause = events[0]?.cause ?? context?.cause ?? 'host';
      const previous = current();
      const state = next ?? previous;
      last = state;
      const open = pending.find((c) => c.transactionId === transactionId);
      if (open) {
        open.events.push(...events);
        if (next) {
          open.next = next;
          open.flows = flows;
        }
        return;
      }
      pending.push({ transactionId, cause, events: [...events], previous, next: state, flows });
    },
    hasPending: () => pending.length > 0,
    /** Takes the queued changes and returns a function that delivers them. */
    take(): () => void {
      const batch = pending;
      pending = [];
      return () => deliver(batch);
    },
  };
}
