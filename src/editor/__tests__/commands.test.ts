import { describe, expect, it } from 'vitest';
import type { BpmnDiagram } from '@/model';
import { createEvent, diffSnapshots, toStructuralSnapshot } from '@/events';
import {
  applySelection,
  carrySelection,
  isValidXmlId,
  selectIds,
  updateConnection,
  updateElement,
  updateProcess,
  type CommandOutcome,
} from '../commands';
import { diagramToFlow } from '../modelAdapter';
import type { EditorSnapshot } from '../types';

function snapshot(): EditorSnapshot {
  const diagram: BpmnDiagram = {
    process: { id: 'Process_1', name: 'Billing', isExecutable: true },
    nodes: [
      { id: 'Start', type: 'startEvent', name: 'Start', position: { x: 0, y: 0 }, size: { width: 36, height: 36 }, properties: {} },
      { id: 'Task', type: 'serviceTask', name: 'Task', position: { x: 100, y: 0 }, size: { width: 240, height: 68 }, properties: {} },
      {
        id: 'Charge',
        type: 'serviceTask',
        name: 'Charge',
        position: { x: 400, y: 0 },
        size: { width: 240, height: 68 },
        properties: {},
        hostRef: 'billing.chargeCard',
      },
      { id: 'Gate', type: 'exclusiveGateway', name: '', position: { x: 700, y: 0 }, size: { width: 152, height: 58 }, properties: {} },
      { id: 'Wait', type: 'timerEvent', name: 'Wait', position: { x: 900, y: 0 }, size: { width: 36, height: 36 }, properties: { duration: 'PT1M' } },
      { id: 'Frame', type: 'subProcess', name: 'Review', position: { x: 0, y: 300 }, size: { width: 480, height: 240 }, properties: {} },
      { id: 'Inner', type: 'userTask', name: 'Check', position: { x: 100, y: 380 }, size: { width: 240, height: 68 }, properties: {}, parentId: 'Frame' },
    ],
    edges: [
      { id: 'Flow_1', source: 'Start', target: 'Task', name: '' },
      { id: 'Flow_2', source: 'Gate', target: 'Task', name: '', isDefault: true },
      { id: 'Flow_3', source: 'Gate', target: 'Wait', name: '' },
    ],
  };
  const { nodes, edges } = diagramToFlow(diagram);
  return { process: diagram.process, nodes, edges };
}

function expectOk(outcome: CommandOutcome): EditorSnapshot {
  if (!outcome.ok) throw new Error(`expected ok, got ${outcome.error.code}: ${outcome.error.message}`);
  return outcome.next;
}

function expectError(outcome: CommandOutcome, code: string) {
  expect(outcome.ok).toBe(false);
  if (!outcome.ok) expect(outcome.error.code).toBe(code);
}

describe('isValidXmlId', () => {
  it('accepts XML names and rejects the rest', () => {
    expect(isValidXmlId('Task_1')).toBe(true);
    expect(isValidXmlId('_a.b-c')).toBe(true);
    expect(isValidXmlId('1Task')).toBe(false);
    expect(isValidXmlId('has space')).toBe(false);
    expect(isValidXmlId('')).toBe(false);
  });
});

describe('updateElement', () => {
  it('renames an element and its flows', () => {
    const next = expectOk(updateElement(snapshot(), 'Task', { id: 'Validate' }));
    expect(next.nodes.some((n) => n.id === 'Task')).toBe(false);
    expect(next.edges.find((e) => e.id === 'Flow_1')?.target).toBe('Validate');
    expect(next.edges.find((e) => e.id === 'Flow_2')?.target).toBe('Validate');
  });

  it('renaming a frame updates the parent of its children', () => {
    const next = expectOk(updateElement(snapshot(), 'Frame', { id: 'ReviewFrame' }));
    expect(next.nodes.find((n) => n.id === 'Inner')?.parentId).toBe('ReviewFrame');
  });

  it('publishes a frame rename as one element.idChanged', () => {
    const before = snapshot();
    const after = expectOk(updateElement(before, 'Frame', { id: 'ReviewFrame' }));
    const events = diffSnapshots(
      toStructuralSnapshot(before.nodes, before.edges, before.process),
      toStructuralSnapshot(after.nodes, after.edges, after.process),
    );
    expect(events.map((e) => e.type)).toEqual(['element.idChanged']);
  });

  it('rejects duplicate and invalid ids', () => {
    expectError(updateElement(snapshot(), 'Task', { id: 'Start' }), 'duplicate_id');
    expectError(updateElement(snapshot(), 'Task', { id: 'Process_1' }), 'duplicate_id');
    expectError(updateElement(snapshot(), 'Task', { id: '9lives' }), 'invalid_id');
    expectError(updateElement(snapshot(), 'Missing', { name: 'x' }), 'not_found');
  });

  it('keeps the same id when the patch repeats it', () => {
    const next = expectOk(updateElement(snapshot(), 'Task', { id: 'Task', name: 'Renamed' }));
    expect(next.nodes.find((n) => n.id === 'Task')?.data.name).toBe('Renamed');
  });

  it('changes a task type only between task types and never with a host ref', () => {
    const next = expectOk(updateElement(snapshot(), 'Task', { type: 'userTask' }));
    expect(next.nodes.find((n) => n.id === 'Task')?.type).toBe('userTask');
    expectError(updateElement(snapshot(), 'Task', { type: 'endEvent' }), 'invalid_type');
    expectError(updateElement(snapshot(), 'Start', { type: 'serviceTask' }), 'invalid_type');
    expectError(updateElement(snapshot(), 'Charge', { type: 'userTask' }), 'type_locked');
  });

  it('merges properties, removes undefined keys, and rejects unknown ones', () => {
    const changed = expectOk(updateElement(snapshot(), 'Wait', { properties: { duration: 'PT5M' } }));
    expect(changed.nodes.find((n) => n.id === 'Wait')?.data.properties).toEqual({ duration: 'PT5M' });

    const removed = expectOk(updateElement(snapshot(), 'Wait', { properties: { duration: undefined } }));
    expect(removed.nodes.find((n) => n.id === 'Wait')?.data.properties).toEqual({});

    expectError(updateElement(snapshot(), 'Wait', { properties: { retries: 3 } }), 'invalid_property');
    expectError(updateElement(snapshot(), 'Task', { properties: { duration: 'PT1M' } }), 'invalid_property');
  });

  it('does not change the input snapshot', () => {
    const before = snapshot();
    const copy = structuredClone(before);
    expectOk(updateElement(before, 'Task', { id: 'Other', name: 'x' }));
    expect(before).toEqual(copy);
  });
});

describe('updateConnection', () => {
  it('renames a flow and checks the id', () => {
    const next = expectOk(updateConnection(snapshot(), 'Flow_1', { id: 'Begin' }));
    expect(next.edges.map((e) => e.id)).toContain('Begin');
    expectError(updateConnection(snapshot(), 'Flow_1', { id: 'Task' }), 'duplicate_id');
    expectError(updateConnection(snapshot(), 'Nope', { name: 'x' }), 'not_found');
  });

  it('sets and clears a flow label without touching the condition', () => {
    const labeled = expectOk(updateConnection(snapshot(), 'Flow_1', { name: 'Approved' }));
    expect(labeled.edges.find((e) => e.id === 'Flow_1')?.data?.name).toBe('Approved');
    const cleared = expectOk(updateConnection(labeled, 'Flow_1', { name: '' }));
    const flow = cleared.edges.find((e) => e.id === 'Flow_1')?.data;
    expect(flow?.name).toBe('');
    expect(flow?.conditionExpression).toBe(snapshot().edges.find((e) => e.id === 'Flow_1')?.data?.conditionExpression);
  });

  it('setting a default flow clears the other default from the same gateway', () => {
    const next = expectOk(updateConnection(snapshot(), 'Flow_3', { isDefault: true }));
    expect(next.edges.find((e) => e.id === 'Flow_3')?.data?.isDefault).toBe(true);
    expect(next.edges.find((e) => e.id === 'Flow_2')?.data?.isDefault).toBe(false);
  });
});

describe('updateProcess', () => {
  it('updates process fields and checks the id against element ids', () => {
    const next = expectOk(updateProcess(snapshot(), { name: 'New', isExecutable: false }));
    expect(next.process).toMatchObject({ name: 'New', isExecutable: false });
    expectError(updateProcess(snapshot(), { id: 'Task' }), 'duplicate_id');
    expectError(updateProcess(snapshot(), { id: 'bad id' }), 'invalid_id');
  });
});

describe('selection helpers', () => {
  it('selectIds sets exactly the given ids and rejects unknown ones', () => {
    const next = expectOk(selectIds(snapshot(), { elementIds: ['Task'], connectionIds: ['Flow_1'] }));
    expect(next.nodes.filter((n) => n.selected).map((n) => n.id)).toEqual(['Task']);
    expect(next.edges.filter((e) => e.selected).map((e) => e.id)).toEqual(['Flow_1']);
    expectError(selectIds(snapshot(), { elementIds: ['Nope'] }), 'not_found');
  });

  it('applySelection clears everything else', () => {
    const selected = expectOk(selectIds(snapshot(), { elementIds: ['Task', 'Start'] }));
    const next = applySelection(selected, { elementIds: ['Start'], connectionIds: [] });
    expect(next.nodes.filter((n) => n.selected).map((n) => n.id)).toEqual(['Start']);
  });

  it('carrySelection follows id changes', () => {
    const events = [
      createEvent('element.idChanged', { oldId: 'Task', newId: 'Validate', hostRef: null }, 'undo', 'tx'),
      createEvent('connection.idChanged', { oldId: 'Flow_1', newId: 'Begin' }, 'undo', 'tx'),
    ];
    expect(
      carrySelection({ elementIds: ['Task', 'Start'], connectionIds: ['Flow_1'] }, events),
    ).toEqual({ elementIds: ['Validate', 'Start'], connectionIds: ['Begin'] });
  });
});
