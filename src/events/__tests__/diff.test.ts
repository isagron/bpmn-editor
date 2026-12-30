import { beforeEach, describe, expect, it } from 'vitest';
import { diffSnapshots } from '../diff';
import { resetIdCounters } from '../ids';
import type { ProcessMeta } from '@/model';
import type { ConnectionSnapshot, ElementSnapshot, StructuralSnapshot } from '../types';

function element(
  id: string,
  overrides: Partial<ElementSnapshot> = {},
): ElementSnapshot {
  return {
    id,
    type: 'serviceTask',
    bpmnType: 'bpmn:ServiceTask',
    hostRef: null,
    name: id,
    position: { x: 0, y: 0 },
    size: { width: 100, height: 60 },
    properties: {},
    ...overrides,
  };
}

function connection(
  id: string,
  source: string,
  target: string,
  overrides: Partial<ConnectionSnapshot> = {},
): ConnectionSnapshot {
  return { id, name: '', source, target, ...overrides };
}

function snap(
  elements: ElementSnapshot[],
  connections: ConnectionSnapshot[] = [],
  process?: ProcessMeta,
): StructuralSnapshot {
  return { elements, connections, ...(process ? { process } : {}) };
}

beforeEach(() => {
  resetIdCounters();
});

describe('diffSnapshots', () => {
  it('emits element.added for a new element', () => {
    const events = diffSnapshots(snap([]), snap([element('A')]), 'edit', 'tx');
    expect(events.map((e) => e.type)).toEqual(['element.added']);
    expect(events[0]).toMatchObject({
      type: 'element.added',
      cause: 'edit',
      transactionId: 'tx',
      detail: { element: { id: 'A' } },
    });
  });

  it('emits connection.removed before element.removed when deleting an element with flows', () => {
    const before = snap(
      [element('A'), element('B')],
      [connection('F1', 'A', 'B'), connection('F2', 'B', 'A')],
    );
    const after = snap([element('B')]);
    const events = diffSnapshots(before, after, 'edit', 'tx');
    expect(events.map((e) => e.type)).toEqual([
      'connection.removed',
      'connection.removed',
      'element.removed',
    ]);
    expect(new Set(events.map((e) => e.transactionId))).toEqual(new Set(['tx']));
  });

  it('emits element.removed for a frame and its children', () => {
    const before = snap([
      element('Frame', { type: 'subProcess', name: 'Review' }),
      element('Start', { type: 'startEvent', parentId: 'Frame', position: { x: 20, y: 40 } }),
      element('End', { type: 'endEvent', parentId: 'Frame', position: { x: 200, y: 40 } }),
    ]);
    const events = diffSnapshots(before, snap([]), 'edit', 'tx');
    expect(events.filter((e) => e.type === 'element.removed')).toHaveLength(3);
  });

  it('emits connection.added when a flow is created', () => {
    const before = snap([element('A'), element('B')]);
    const after = snap([element('A'), element('B')], [connection('F1', 'A', 'B')]);
    const events = diffSnapshots(before, after);
    expect(events.map((e) => e.type)).toEqual(['connection.added']);
  });

  it('emits element.moved when the stored position changes', () => {
    const before = snap([element('A', { position: { x: 0, y: 0 } })]);
    const after = snap([element('A', { position: { x: 40, y: 10 } })]);
    const events = diffSnapshots(before, after);
    expect(events).toEqual([
      expect.objectContaining({
        type: 'element.moved',
        detail: {
          elementId: 'A',
          previousPosition: { x: 0, y: 0 },
          nextPosition: { x: 40, y: 10 },
        },
      }),
    ]);
  });

  it('emits element.parentChanged and element.moved when reparenting changes both', () => {
    const before = snap([
      element('Frame', { type: 'subProcess', name: 'Review' }),
      element('A', { position: { x: 100, y: 100 } }),
    ]);
    const after = snap([
      element('Frame', { type: 'subProcess', name: 'Review' }),
      element('A', { position: { x: 20, y: 30 }, parentId: 'Frame' }),
    ]);
    const events = diffSnapshots(before, after, 'edit', 'tx');
    expect(events.map((e) => e.type)).toEqual(['element.parentChanged', 'element.moved']);
    expect(events.every((e) => e.transactionId === 'tx')).toBe(true);
  });

  it('emits three element.added events when an inline sub-process is added', () => {
    const after = snap([
      element('Sub_1', { type: 'subProcess' }),
      element('Start_1', { type: 'startEvent', parentId: 'Sub_1' }),
      element('End_1', { type: 'endEvent', parentId: 'Sub_1' }),
    ]);
    const events = diffSnapshots(snap([]), after);
    expect(events.filter((e) => e.type === 'element.added')).toHaveLength(3);
  });

  it('emits insert-on-edge as remove, add element, add two connections', () => {
    const before = snap(
      [element('A'), element('B')],
      [connection('F1', 'A', 'B')],
    );
    const after = snap(
      [element('A'), element('B'), element('C')],
      [connection('F1', 'A', 'C'), connection('F2', 'C', 'B')],
    );
    const events = diffSnapshots(before, after);
    // F1 kept the same id but changed target, so it is treated as an id-stable update
    // only when source+target stay the same. Here target changed → remove old + add new.
    expect(events.map((e) => e.type)).toEqual([
      'connection.removed',
      'element.added',
      'connection.added',
      'connection.added',
    ]);
  });

  it('emits one element.propertiesChanged with old and new values for a name and property edit', () => {
    const before = snap([
      element('A', { name: 'Old', hostRef: 'charge', properties: { duration: 'PT1M' } }),
    ]);
    const after = snap([
      element('A', { name: 'New', hostRef: 'charge', properties: { duration: 'PT5M' } }),
    ]);
    const events = diffSnapshots(before, after, 'edit', 'tx');
    expect(events).toEqual([
      expect.objectContaining({
        type: 'element.propertiesChanged',
        detail: {
          elementId: 'A',
          hostRef: 'charge',
          changes: [
            { key: 'name', oldValue: 'Old', newValue: 'New' },
            { key: 'duration', oldValue: 'PT1M', newValue: 'PT5M' },
          ],
        },
      }),
    ]);
  });

  it('reports a removed property with newValue undefined', () => {
    const before = snap([element('A', { properties: { duration: 'PT1M' } })]);
    const after = snap([element('A')]);
    const [event] = diffSnapshots(before, after);
    expect(event).toMatchObject({
      type: 'element.propertiesChanged',
      detail: { changes: [{ key: 'duration', oldValue: 'PT1M', newValue: undefined }] },
    });
  });

  it('emits connection.propertiesChanged and treats an empty condition as none', () => {
    const before = snap(
      [element('A'), element('B')],
      [connection('F1', 'A', 'B', { conditionExpression: '' })],
    );
    const sameAfter = snap(
      [element('A'), element('B')],
      [connection('F1', 'A', 'B')],
    );
    expect(diffSnapshots(before, sameAfter)).toEqual([]);

    const after = snap(
      [element('A'), element('B')],
      [connection('F1', 'A', 'B', { name: 'yes', isDefault: true })],
    );
    const events = diffSnapshots(before, after);
    expect(events).toEqual([
      expect.objectContaining({
        type: 'connection.propertiesChanged',
        detail: {
          connectionId: 'F1',
          changes: [
            { key: 'name', oldValue: '', newValue: 'yes' },
            { key: 'isDefault', oldValue: false, newValue: true },
          ],
        },
      }),
    ]);
  });

  it('emits process.propertiesChanged for process fields', () => {
    const process: ProcessMeta = {
      id: 'Process_1',
      name: 'Old',
      isExecutable: true,
      targetNamespace: 'http://bpmn.io/schema/bpmn',
    };
    const events = diffSnapshots(
      snap([], [], process),
      snap([], [], { ...process, name: 'New', isExecutable: false }),
    );
    expect(events).toEqual([
      expect.objectContaining({
        type: 'process.propertiesChanged',
        detail: {
          changes: [
            { key: 'name', oldValue: 'Old', newValue: 'New' },
            { key: 'isExecutable', oldValue: true, newValue: false },
          ],
        },
      }),
    ]);
  });

  it('emits nothing when only size changes', () => {
    const before = snap([element('A', { size: { width: 100, height: 60 } })]);
    const after = snap([element('A', { size: { width: 240, height: 160 } })]);
    expect(diffSnapshots(before, after)).toEqual([]);
  });

  it('emits element.idChanged for an id rename, with the hostRef', () => {
    const before = snap([element('OldId', { name: 'Charge', hostRef: 'charge', position: { x: 10, y: 20 } })]);
    const after = snap([element('NewId', { name: 'Charge', hostRef: 'charge', position: { x: 10, y: 20 } })]);
    expect(diffSnapshots(before, after)).toEqual([
      expect.objectContaining({
        type: 'element.idChanged',
        detail: { oldId: 'OldId', newId: 'NewId', hostRef: 'charge' },
      }),
    ]);
  });

  it('renaming an element with flows reports only the id change', () => {
    const before = snap(
      [element('A', { name: 'a' }), element('B', { position: { x: 200, y: 0 } })],
      [connection('F1', 'A', 'B')],
    );
    const after = snap(
      [element('A2', { name: 'a' }), element('B', { position: { x: 200, y: 0 } })],
      [connection('F1', 'A2', 'B')],
    );
    expect(diffSnapshots(before, after).map((e) => e.type)).toEqual(['element.idChanged']);
  });

  it('renaming a frame reports only the frame id change, not its children', () => {
    const before = snap(
      [
        element('Frame', { type: 'subProcess', name: 'Review' }),
        element('Start', { type: 'startEvent', parentId: 'Frame', position: { x: 20, y: 40 } }),
        element('End', { type: 'endEvent', parentId: 'Frame', position: { x: 200, y: 40 } }),
      ],
      [connection('F1', 'Start', 'End')],
    );
    const after = snap(
      [
        element('Review', { type: 'subProcess', name: 'Review' }),
        element('Start', { type: 'startEvent', parentId: 'Review', position: { x: 20, y: 40 } }),
        element('End', { type: 'endEvent', parentId: 'Review', position: { x: 200, y: 40 } }),
      ],
      [connection('F1', 'Start', 'End')],
    );
    const events = diffSnapshots(before, after);
    expect(events.map((e) => e.type)).toEqual(['element.idChanged']);
    expect(events[0]).toMatchObject({ detail: { oldId: 'Frame', newId: 'Review' } });
  });

  it('emits connection.idChanged for a connection rename', () => {
    const before = snap([element('A'), element('B')], [connection('F1', 'A', 'B')]);
    const after = snap([element('A'), element('B')], [connection('Approve', 'A', 'B')]);
    expect(diffSnapshots(before, after)).toEqual([
      expect.objectContaining({
        type: 'connection.idChanged',
        detail: { oldId: 'F1', newId: 'Approve' },
      }),
    ]);
  });

  it('orders events: id changes, removals, parent, moves, properties, additions', () => {
    const before = snap(
      [
        element('Frame', { type: 'subProcess', position: { x: 500, y: 500 } }),
        element('A', { name: 'a' }),
        element('B', { position: { x: 100, y: 0 } }),
        element('Gone', { position: { x: 300, y: 300 } }),
      ],
      [connection('F1', 'A', 'B'), connection('F2', 'B', 'Gone')],
    );
    const after = snap(
      [
        element('Frame', { type: 'subProcess', position: { x: 500, y: 500 } }),
        element('A1', { name: 'a' }),
        element('B', { position: { x: 20, y: 20 }, parentId: 'Frame', name: 'renamed' }),
        element('New', { position: { x: 900, y: 0 } }),
      ],
      [connection('F1', 'A1', 'B'), connection('F3', 'B', 'New')],
    );
    expect(diffSnapshots(before, after).map((e) => e.type)).toEqual([
      'element.idChanged',
      'connection.removed',
      'element.removed',
      'element.parentChanged',
      'element.moved',
      'element.propertiesChanged',
      'element.added',
      'connection.added',
    ]);
  });

  it('emits element.removed with undo cause when undoing an add', () => {
    const before = snap([element('A')]);
    const after = snap([]);
    const events = diffSnapshots(before, after, 'undo', 'tx_undo');
    expect(events).toEqual([
      expect.objectContaining({
        type: 'element.removed',
        cause: 'undo',
        transactionId: 'tx_undo',
      }),
    ]);
  });

  it('does not invent diagram.replaced from a structural diff', () => {
    const events = diffSnapshots(snap([element('A')]), snap([]));
    expect(events.some((e) => e.type === 'diagram.replaced')).toBe(false);
  });

  it('does not emit element.moved for children whose relative position stayed the same', () => {
    const before = snap([
      element('Frame', { type: 'subProcess', position: { x: 0, y: 0 } }),
      element('Child', { parentId: 'Frame', position: { x: 20, y: 40 } }),
    ]);
    const after = snap([
      element('Frame', { type: 'subProcess', position: { x: 100, y: 50 } }),
      element('Child', { parentId: 'Frame', position: { x: 20, y: 40 } }),
    ]);
    const events = diffSnapshots(before, after);
    expect(events.map((e) => e.type)).toEqual(['element.moved']);
    expect(events[0]).toMatchObject({ detail: { elementId: 'Frame' } });
  });
});

describe('connection endpoints', () => {
  const a = element('A', { hostRef: 'a.ref' });
  const b = element('B', { position: { x: 200, y: 0 } });
  const c = element('C', { position: { x: 400, y: 0 } });
  const f1 = connection('F1', 'A', 'B');
  const f2 = connection('F2', 'B', 'C');

  it('describes both ends of an added connection', () => {
    const [event] = diffSnapshots(snap([a, b, c], [f1]), snap([a, b, c], [f1, f2]));
    expect(event.detail).toEqual({
      connection: f2,
      source: { element: b, removed: false, incoming: ['F1'], outgoing: ['F2'] },
      target: { element: c, removed: false, incoming: ['F2'], outgoing: [] },
    });
  });

  it('describes both ends after a connection is removed', () => {
    const [event] = diffSnapshots(snap([a, b, c], [f1, f2]), snap([a, b, c], [f2]));
    expect(event.detail).toEqual({
      connection: f1,
      source: { element: a, removed: false, incoming: [], outgoing: [] },
      target: { element: b, removed: false, incoming: [], outgoing: ['F2'] },
    });
  });

  it('flags an end removed in the same transaction', () => {
    const [event] = diffSnapshots(snap([a, b], [f1]), snap([a]));
    expect(event.detail).toMatchObject({
      source: { removed: false, outgoing: [] },
      target: { element: b, removed: true, incoming: [], outgoing: [] },
    });
  });

  it('uses the new id of an end renamed in the same transaction', () => {
    const events = diffSnapshots(snap([a, b], [f1]), snap([{ ...a, id: 'A2' }, b]));
    const removed = events.find((e) => e.type === 'connection.removed');
    expect(removed?.detail).toMatchObject({ source: { element: { id: 'A2' }, removed: false } });
  });
});
