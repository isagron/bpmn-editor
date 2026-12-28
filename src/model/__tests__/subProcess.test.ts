import { describe, expect, it } from 'vitest';
import {
  createNode,
  createSubProcessNodes,
  findContainingFrame,
  validateConnection,
  validateDiagram,
  type BpmnDiagram,
  type BpmnNode,
} from '../index';

function diagramWith(nodes: BpmnNode[]): BpmnDiagram {
  return {
    process: { id: 'Process_1', name: 'P', isExecutable: true },
    nodes,
    edges: [],
  };
}

describe('inline sub-process model (Story 11)', () => {
  it('a new sub-process holds one start and one end event and is valid (AC11.4)', () => {
    const [frame, start, end] = createSubProcessNodes({ x: 300, y: 150 }, new Set(['Process_1']));

    expect(frame.type).toBe('subProcess');
    expect(start.type).toBe('startEvent');
    expect(end.type).toBe('endEvent');
    expect(start.parentId).toBe(frame.id);
    expect(end.parentId).toBe(frame.id);

    // The children sit inside the frame, below the title bar.
    for (const child of [start, end]) {
      expect(child.position.x).toBeGreaterThanOrEqual(frame.position.x);
      expect(child.position.x + child.size.width).toBeLessThanOrEqual(frame.position.x + frame.size.width);
      expect(child.position.y).toBeGreaterThan(frame.position.y + 40);
    }

    expect(validateDiagram(diagramWith([frame, start, end]))).toEqual([]);
  });

  it('gives the new frame and its children IDs that do not clash with existing ones', () => {
    const existing = new Set(['SubProcess_1', 'StartEvent_1', 'EndEvent_1']);
    const [frame, start, end] = createSubProcessNodes({ x: 0, y: 0 }, existing);
    const ids = [frame.id, start.id, end.id];
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(existing.has(id)).toBe(false);
  });

  it('reports a violation when a sub-process has no start event (V9) or no end event (V10)', () => {
    const frame = createNode('subProcess', { x: 0, y: 0 }, new Set());
    const onlyEnd = createNode('endEvent', { x: 10, y: 100 }, new Set(), { parentId: frame.id });
    const violations = validateDiagram(diagramWith([frame, onlyEnd]));
    expect(violations.map((v) => [v.elementId, v.ruleId])).toEqual([[frame.id, 'V9']]);

    const startOnly = createNode('startEvent', { x: 10, y: 100 }, new Set(['x']), { parentId: frame.id });
    const noEnd = validateDiagram(diagramWith([frame, startOnly]));
    expect(noEnd.map((v) => v.ruleId)).toEqual(['V10']);
  });

  it('reports V9 when a sub-process has two start events', () => {
    const [frame, start, end] = createSubProcessNodes({ x: 0, y: 0 }, new Set());
    const extraStart = createNode('startEvent', { x: 60, y: 200 }, new Set([frame.id, start.id, end.id]), {
      parentId: frame.id,
    });
    const violations = validateDiagram(diagramWith([frame, start, end, extraStart]));
    expect(violations.map((v) => v.ruleId)).toEqual(['V9']);
    expect(violations[0].message).toContain('found 2');
  });

  it('finds the frame that contains a point and ignores the excluded frame', () => {
    const frames = [{ id: 'SubProcess_1', position: { x: 100, y: 100 }, size: { width: 480, height: 240 } }];
    expect(findContainingFrame({ x: 150, y: 150 }, frames)).toBe('SubProcess_1');
    expect(findContainingFrame({ x: 100, y: 100 }, frames)).toBe('SubProcess_1');
    expect(findContainingFrame({ x: 50, y: 150 }, frames)).toBeUndefined();
    expect(findContainingFrame({ x: 150, y: 150 }, frames, 'SubProcess_1')).toBeUndefined();
  });

  it('rejects a flow that crosses the frame boundary (R11.4) and allows one inside the frame', () => {
    const [frame, start, end] = createSubProcessNodes({ x: 300, y: 150 }, new Set());
    const outside = createNode('serviceTask', { x: 0, y: 0 }, new Set([frame.id, start.id, end.id]));

    const crossIn = validateConnection(outside, start, []);
    expect(crossIn).toEqual({ valid: false, reason: 'Flows cannot cross a sub-process boundary.' });

    const crossOut = validateConnection(end, outside, []);
    expect(crossOut.valid).toBe(false);

    // The frame itself cannot be wired to its own children either.
    expect(validateConnection(frame, start, []).valid).toBe(false);

    const inside = createNode('serviceTask', { x: 400, y: 260 }, new Set([frame.id, start.id, end.id]), {
      parentId: frame.id,
    });
    expect(validateConnection(start, inside, []).valid).toBe(true);
  });
});
