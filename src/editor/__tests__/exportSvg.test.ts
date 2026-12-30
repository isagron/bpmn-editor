import { describe, expect, it } from 'vitest';
import { boundsOfNodes, frameForBounds, svgFromDataUrl } from '../exportSvg';
import { diagramToFlow } from '../modelAdapter';

describe('exportSvg layout', () => {
  const { nodes } = diagramToFlow({
    process: { id: 'P', name: 'P', isExecutable: true },
    nodes: [
      { id: 'Start', type: 'startEvent', name: 'Start', position: { x: 40, y: 80 }, size: { width: 36, height: 36 }, properties: {} },
      { id: 'Task', type: 'serviceTask', name: 'Task', position: { x: 200, y: 60 }, size: { width: 240, height: 68 }, properties: {} },
      { id: 'Frame', type: 'subProcess', name: 'Frame', position: { x: 500, y: 40 }, size: { width: 300, height: 160 }, properties: {} },
      { id: 'Child', type: 'userTask', name: 'Child', position: { x: 40, y: 50 }, size: { width: 180, height: 60 }, properties: {}, parentId: 'Frame' },
    ],
    edges: [],
  });

  it('covers every node, including children of a sub-process', () => {
    expect(boundsOfNodes(nodes)).toEqual({ x: 40, y: 40, width: 760, height: 160 });
  });

  it('returns null when there are no nodes', () => {
    expect(boundsOfNodes([])).toBeNull();
  });

  it('centers the diagram with equal padding', () => {
    const frame = frameForBounds({ x: 40, y: 40, width: 760, height: 160 }, 20);
    expect(frame).toEqual({
      width: 800,
      height: 200,
      transform: 'translate(-20px, -20px) scale(1)',
    });
  });

  it('decodes an SVG data URL', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
    expect(svgFromDataUrl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)).toBe(svg);
  });
});
