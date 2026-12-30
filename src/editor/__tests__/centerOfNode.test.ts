import { describe, expect, it } from 'vitest';
import { centerOfNode, diagramToFlow } from '../modelAdapter';

describe('centerOfNode', () => {
  const { nodes } = diagramToFlow({
    process: { id: 'P', name: 'P', isExecutable: true },
    nodes: [
      { id: 'Frame', type: 'subProcess', name: '', position: { x: 100, y: 200 }, size: { width: 400, height: 200 }, properties: {} },
      { id: 'Child', type: 'userTask', name: '', position: { x: 150, y: 250 }, size: { width: 100, height: 60 }, properties: {}, parentId: 'Frame' },
    ],
    edges: [],
  });

  it('returns the absolute center, also inside a sub-process', () => {
    expect(centerOfNode(nodes, 'Frame')).toEqual({ x: 300, y: 300 });
    expect(centerOfNode(nodes, 'Child')).toEqual({ x: 200, y: 280 });
  });

  it('returns null for an unknown id', () => {
    expect(centerOfNode(nodes, 'Missing')).toBeNull();
  });
});
