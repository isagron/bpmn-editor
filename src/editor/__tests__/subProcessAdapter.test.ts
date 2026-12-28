import { describe, expect, it } from 'vitest';
import { importBpmnXml } from '../../bpmn';
import subProcessXml from '../../bpmn/__fixtures__/subProcess.bpmn?raw';
import { absolutePositionOf, diagramToFlow, flowToDiagram, sortParentsFirst } from '../modelAdapter';
import type { FlowBpmnNode } from '../types';

const PROCESS = { id: 'claimProcess', name: 'Claim Process', isExecutable: true };

function byId(nodes: FlowBpmnNode[]): Map<string, FlowBpmnNode> {
  return new Map(nodes.map((n) => [n.id, n]));
}

describe('model adapter for inline sub-processes (Story 11, OQ-8)', () => {
  it('stores children relative to their frame in React Flow and puts the frame first', async () => {
    const diagram = await importBpmnXml(subProcessXml);
    const { nodes } = diagramToFlow(diagram);

    // React Flow needs a parent before its children.
    const order = nodes.map((n) => n.id);
    expect(order.indexOf('ReviewFrame')).toBeLessThan(order.indexOf('CheckDocs'));
    expect(order.indexOf('ReviewFrame')).toBeLessThan(order.indexOf('ReviewEnd'));

    const frame = byId(nodes).get('ReviewFrame');
    expect(frame?.width).toBe(480);
    expect(frame?.height).toBe(240);

    const checkDocs = byId(nodes).get('CheckDocs');
    expect(checkDocs?.parentId).toBe('ReviewFrame');
    expect(checkDocs?.extent).toBe('parent');
    // Absolute (460, 250) minus the frame origin (300, 150).
    expect(checkDocs?.position).toEqual({ x: 160, y: 100 });

    const claimStart = byId(nodes).get('ClaimStart');
    expect(claimStart?.parentId).toBeUndefined();
    expect(claimStart?.position).toEqual({ x: 120, y: 252 });
  });

  it('converts back to absolute model positions without losing nesting', async () => {
    const diagram = await importBpmnXml(subProcessXml);
    const flow = diagramToFlow(diagram);
    const back = flowToDiagram(PROCESS, flow.nodes, flow.edges);

    const original = new Map(diagram.nodes.map((n) => [n.id, n]));
    for (const node of back.nodes) {
      expect(node).toEqual(original.get(node.id));
    }
    expect(back.nodes).toHaveLength(diagram.nodes.length);
  });

  it('moving a frame moves its children on the canvas, and resizing does not (R11.5, R11.6)', async () => {
    const diagram = await importBpmnXml(subProcessXml);
    const { nodes } = diagramToFlow(diagram);

    // Moving the frame changes only its own position; children keep their relative offsets.
    const moved = nodes.map((n) =>
      n.id === 'ReviewFrame' ? { ...n, position: { x: n.position.x + 50, y: n.position.y + 20 } } : n,
    );
    const movedDiagram = flowToDiagram(PROCESS, moved, []);
    expect(movedDiagram.nodes.find((n) => n.id === 'CheckDocs')?.position).toEqual({ x: 510, y: 270 });

    // Resizing the frame changes only its size; children keep their absolute positions.
    const resized = nodes.map((n) =>
      n.id === 'ReviewFrame'
        ? { ...n, width: 700, height: 360, data: { ...n.data, size: { width: 700, height: 360 } } }
        : n,
    );
    const resizedDiagram = flowToDiagram(PROCESS, resized, []);
    expect(resizedDiagram.nodes.find((n) => n.id === 'CheckDocs')?.position).toEqual({ x: 460, y: 250 });
    expect(resizedDiagram.nodes.find((n) => n.id === 'ReviewFrame')?.size).toEqual({
      width: 700,
      height: 360,
    });
  });

  it('computes absolute positions through the frame chain', async () => {
    const diagram = await importBpmnXml(subProcessXml);
    const { nodes } = diagramToFlow(diagram);
    const lookup = byId(nodes);
    expect(absolutePositionOf(lookup.get('ReviewEnd')!, lookup)).toEqual({ x: 696, y: 272 });
  });

  it('sorts parents before their children and keeps the order otherwise', () => {
    const sorted = sortParentsFirst([
      { id: 'child', parentId: 'frame' },
      { id: 'loose' },
      { id: 'frame' },
      { id: 'other' },
    ]);
    expect(sorted.map((n) => n.id)).toEqual(['loose', 'frame', 'other', 'child']);
  });
});
