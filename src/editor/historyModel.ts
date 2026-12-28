import type { HostHistoryEntryState } from '@/events';

/**
 * One undo timeline for the editor and the host. Each entry holds a diagram state and the host
 * changes made when moving into it. Pure functions, so they can be tested without React.
 */

/** A host change, recorded with the data before and after it. */
export interface HostEntryRecord {
  elementId?: string;
  label: string;
  before: unknown;
  after: unknown;
}

export interface HistoryEntry<T> {
  state: T;
  hostEntries: HostEntryRecord[];
}

export interface HistoryState<T> {
  past: HistoryEntry<T>[];
  present: HistoryEntry<T>;
  future: HistoryEntry<T>[];
}

/** One undo or redo: the states on each side and the host changes it crosses. */
export interface HistoryStep<T> {
  before: T;
  after: T;
  hostEntries: HostEntryRecord[];
}

/** Entries kept, the present included. */
export const MAX_HISTORY = 50;

export function createHistory<T>(state: T): HistoryState<T> {
  return { past: [], present: { state, hostEntries: [] }, future: [] };
}

export interface PushOptions<T> {
  hostEntries?: HostEntryRecord[];
  /**
   * The state to keep in the past instead of the present. Used when the present was already
   * changed in place, for example during a drag.
   */
  baseline?: T;
}

export function pushHistory<T>(
  history: HistoryState<T>,
  state: T,
  options: PushOptions<T> = {},
): HistoryState<T> {
  const previous =
    options.baseline !== undefined ? { ...history.present, state: options.baseline } : history.present;
  return {
    past: [...history.past, previous].slice(-(MAX_HISTORY - 1)),
    present: { state, hostEntries: options.hostEntries ?? [] },
    future: [],
  };
}

/** Changes the present entry in place: a new state and more host changes, in the same undo step. */
export function amendHistory<T>(
  history: HistoryState<T>,
  state: T,
  hostEntries: HostEntryRecord[] = [],
): HistoryState<T> {
  return {
    ...history,
    present: { state, hostEntries: [...history.present.hostEntries, ...hostEntries] },
  };
}

/** Replaces the present state without creating an undo step (selection, drag in progress, resize). */
export function replaceHistory<T>(history: HistoryState<T>, state: T): HistoryState<T> {
  return { ...history, present: { ...history.present, state } };
}

export function undoHistory<T>(
  history: HistoryState<T>,
): { history: HistoryState<T>; step: HistoryStep<T> } | null {
  if (history.past.length === 0) return null;
  const previous = history.past[history.past.length - 1];
  return {
    history: {
      past: history.past.slice(0, -1),
      present: previous,
      future: [history.present, ...history.future],
    },
    step: {
      before: history.present.state,
      after: previous.state,
      hostEntries: history.present.hostEntries,
    },
  };
}

export function redoHistory<T>(
  history: HistoryState<T>,
): { history: HistoryState<T>; step: HistoryStep<T> } | null {
  if (history.future.length === 0) return null;
  const next = history.future[0];
  return {
    history: {
      past: [...history.past, history.present],
      present: next,
      future: history.future.slice(1),
    },
    step: {
      before: history.present.state,
      after: next.state,
      hostEntries: next.hostEntries,
    },
  };
}

/** The states the host applies on undo: newest change first, each with its `before` value. */
export function hostUndoStates(entries: HostEntryRecord[]): HostHistoryEntryState[] {
  return [...entries].reverse().map((entry) => ({
    ...(entry.elementId !== undefined ? { elementId: entry.elementId } : {}),
    label: entry.label,
    state: structuredClone(entry.before),
  }));
}

/** The states the host applies on redo: oldest change first, each with its `after` value. */
export function hostRedoStates(entries: HostEntryRecord[]): HostHistoryEntryState[] {
  return entries.map((entry) => ({
    ...(entry.elementId !== undefined ? { elementId: entry.elementId } : {}),
    label: entry.label,
    state: structuredClone(entry.after),
  }));
}

/**
 * Copies a host change so later changes to the host's objects cannot alter history.
 * Returns null when the data cannot be copied (functions, class instances with handles, ...).
 */
export function cloneHostEntry(entry: HostEntryRecord): HostEntryRecord | null {
  try {
    return {
      ...(entry.elementId !== undefined ? { elementId: entry.elementId } : {}),
      label: entry.label,
      before: structuredClone(entry.before),
      after: structuredClone(entry.after),
    };
  } catch {
    return null;
  }
}
