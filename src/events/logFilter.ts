import { CANVAS_EVENT_TYPES, type CanvasEvent, type CanvasEventType } from './types';

export const EVENT_FILTER_STORAGE_KEY = 'bpmn-editor-event-filter';
export const MAX_LOG_ENTRIES = 500;

export type EventTypeFilter = Record<CanvasEventType, boolean>;

export interface EventLogSettings {
  types: EventTypeFilter;
  /** When false, the console subscriber writes nothing. */
  consoleEnabled: boolean;
}

export function createDefaultEventLogSettings(): EventLogSettings {
  const types = {} as EventTypeFilter;
  for (const type of CANVAS_EVENT_TYPES) {
    types[type] = true;
  }
  return { types, consoleEnabled: true };
}

export function loadEventLogSettings(): EventLogSettings {
  const defaults = createDefaultEventLogSettings();
  try {
    const raw = localStorage.getItem(EVENT_FILTER_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<EventLogSettings> & {
      types?: Partial<EventTypeFilter>;
    };
    const types = { ...defaults.types };
    if (parsed.types && typeof parsed.types === 'object') {
      for (const type of CANVAS_EVENT_TYPES) {
        if (typeof parsed.types[type] === 'boolean') {
          types[type] = parsed.types[type]!;
        }
      }
    }
    return {
      types,
      consoleEnabled:
        typeof parsed.consoleEnabled === 'boolean' ? parsed.consoleEnabled : defaults.consoleEnabled,
    };
  } catch {
    return defaults;
  }
}

export function saveEventLogSettings(settings: EventLogSettings): void {
  try {
    localStorage.setItem(EVENT_FILTER_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function isTypeEnabled(settings: EventLogSettings, type: CanvasEventType): boolean {
  return settings.types[type] !== false;
}

/**
 * Appends an event to a session log when its type is enabled. Caps the list at
 * MAX_LOG_ENTRIES by dropping the oldest entries.
 */
export function appendToLog(
  log: CanvasEvent[],
  event: CanvasEvent,
  settings: EventLogSettings,
): CanvasEvent[] {
  if (!isTypeEnabled(settings, event.type)) return log;
  const next = [...log, event];
  if (next.length <= MAX_LOG_ENTRIES) return next;
  return next.slice(next.length - MAX_LOG_ENTRIES);
}

/**
 * Returns true when the console subscriber should print this event.
 */
export function shouldPrintToConsole(event: CanvasEvent, settings: EventLogSettings): boolean {
  return settings.consoleEnabled && isTypeEnabled(settings, event.type);
}
