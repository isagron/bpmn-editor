import { describe, expect, it } from 'vitest';
import {
  appendToLog,
  createDefaultEventLogSettings,
  MAX_LOG_ENTRIES,
  shouldPrintToConsole,
} from '../logFilter';
import type { CanvasEvent } from '../types';

function event(type: CanvasEvent['type'], id: string): CanvasEvent {
  if (type === 'element.moved') {
    return {
      id,
      type,
      timestamp: '2026-01-01T00:00:00.000Z',
      cause: 'edit',
      transactionId: 'tx',
      detail: {
        elementId: 'A',
        previousPosition: { x: 0, y: 0 },
        nextPosition: { x: 1, y: 1 },
      },
    };
  }
  return {
    id,
    type: 'element.added',
    timestamp: '2026-01-01T00:00:00.000Z',
    cause: 'edit',
    transactionId: 'tx',
    detail: {
      element: {
        id: 'A',
        type: 'serviceTask',
        bpmnType: 'bpmn:ServiceTask',
        hostRef: null,
        name: 'A',
        position: { x: 0, y: 0 },
        size: { width: 100, height: 60 },
        properties: {},
      },
    },
  };
}

describe('log filter', () => {
  it('omits a disabled type from the log while a host-style list still receives it', () => {
    const settings = createDefaultEventLogSettings();
    settings.types['element.moved'] = false;

    const host: CanvasEvent[] = [];
    const moved = event('element.moved', '1');
    const added = event('element.added', '2');

    // Host always receives the published event.
    host.push(moved);
    host.push(added);

    let log: CanvasEvent[] = [];
    log = appendToLog(log, moved, settings);
    log = appendToLog(log, added, settings);

    expect(log.map((e) => e.type)).toEqual(['element.added']);
    expect(host.map((e) => e.type)).toEqual(['element.moved', 'element.added']);
  });

  it('prints nothing to the console when the console switch is off', () => {
    const settings = createDefaultEventLogSettings();
    settings.consoleEnabled = false;

    const added = event('element.added', '1');
    let log: CanvasEvent[] = [];
    log = appendToLog(log, added, settings);

    expect(log).toHaveLength(1);
    expect(shouldPrintToConsole(added, settings)).toBe(false);
  });

  it('still prints enabled types when the console switch is on', () => {
    const settings = createDefaultEventLogSettings();
    expect(shouldPrintToConsole(event('element.added', '1'), settings)).toBe(true);
    settings.types['element.added'] = false;
    expect(shouldPrintToConsole(event('element.added', '2'), settings)).toBe(false);
  });

  it('caps the log at MAX_LOG_ENTRIES by dropping the oldest', () => {
    const settings = createDefaultEventLogSettings();
    let log: CanvasEvent[] = [];
    for (let i = 0; i < MAX_LOG_ENTRIES + 25; i += 1) {
      log = appendToLog(log, event('element.added', `evt_${i}`), settings);
    }
    expect(log).toHaveLength(MAX_LOG_ENTRIES);
    expect(log[0].id).toBe(`evt_25`);
    expect(log[log.length - 1].id).toBe(`evt_${MAX_LOG_ENTRIES + 24}`);
  });
});
