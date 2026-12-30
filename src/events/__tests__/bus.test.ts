import { describe, expect, it, vi } from 'vitest';
import { createEventBus } from '../bus';
import type { CanvasEvent } from '../types';

function sampleEvent(type: CanvasEvent['type'] = 'element.added'): CanvasEvent {
  if (type === 'element.added') {
    return {
      id: 'evt_1',
      type,
      timestamp: '2026-01-01T00:00:00.000Z',
      cause: 'edit',
      transactionId: 'tx_1',
      detail: {
        element: {
          id: 'ServiceTask_1',
          type: 'serviceTask',
          bpmnType: 'bpmn:ServiceTask',
          hostRef: null,
          name: 'Charge',
          position: { x: 0, y: 0 },
          size: { width: 100, height: 60 },
          properties: {},
        },
      },
    };
  }
  return {
    id: 'evt_2',
    type: 'connection.added',
    timestamp: '2026-01-01T00:00:00.000Z',
    cause: 'edit',
    transactionId: 'tx_1',
    detail: {
      connection: {
        id: 'Flow_1',
        name: '',
        source: 'A',
        target: 'B',
      },
      source: null,
      target: null,
    },
  };
}

describe('createEventBus', () => {
  it('calls a typed subscriber only for that type', () => {
    const bus = createEventBus();
    const onAdded = vi.fn();
    const onConnection = vi.fn();
    bus.subscribe('element.added', onAdded);
    bus.subscribe('connection.added', onConnection);

    bus.publish(sampleEvent('element.added'));

    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(onConnection).not.toHaveBeenCalled();
  });

  it('calls a wildcard subscriber for every type', () => {
    const bus = createEventBus();
    const onAny = vi.fn();
    bus.subscribe('*', onAny);

    bus.publish(sampleEvent('element.added'));
    bus.publish(sampleEvent('connection.added'));

    expect(onAny).toHaveBeenCalledTimes(2);
  });

  it('stops calling a handler after unsubscribe', () => {
    const bus = createEventBus();
    const onAdded = vi.fn();
    const unsubscribe = bus.subscribe('element.added', onAdded);

    bus.publish(sampleEvent('element.added'));
    unsubscribe();
    bus.publish(sampleEvent('element.added'));

    expect(onAdded).toHaveBeenCalledTimes(1);
  });

  it('keeps calling later handlers when one throws', () => {
    const bus = createEventBus();
    const first = vi.fn(() => {
      throw new Error('boom');
    });
    const second = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    bus.subscribe('element.added', first);
    bus.subscribe('element.added', second);
    bus.publish(sampleEvent('element.added'));

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });
});
