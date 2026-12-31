import { describe, expect, it } from 'vitest';
import { DEFAULT_VALIDATION_CONFIG, type BpmnNodeType } from '@/model';
import { flattenPaletteElements, type ResolvedPaletteElement, type ResolvedPaletteFolder, type ResolvedPaletteNode } from '@/palette';
import { connectableTree, filterPaletteNodes, offeredAfter, placeConnectedElement } from '../connectedElement';

const el = (id: string, nodeType: BpmnNodeType): ResolvedPaletteElement => ({
  kind: 'element', id, label: id, bpmnType: '', nodeType, icon: 'Cog', color: 'red',
});
const folder = (id: string, ...children: ResolvedPaletteNode[]): ResolvedPaletteFolder => ({
  kind: 'folder', id, label: id, color: 'red', children,
});

describe('connectableTree', () => {
  const tree = [
    folder('starts', el('start', 'startEvent')),
    folder('events', el('begin', 'startEvent'), el('end', 'endEvent')),
    folder('flows', folder('nested', el('sub', 'subProcess'))),
    folder('empty'),
  ];
  const ids = (nodes: ResolvedPaletteNode[]) => flattenPaletteElements(nodes).map((e) => e.id);

  it('drops elements without incoming flows and empty folders', () => {
    const result = connectableTree(tree, false);
    expect(result.map((f) => f.id)).toEqual(['events', 'flows']);
    expect(ids(result)).toEqual(['end', 'sub']);
  });

  it('drops sub-processes inside a sub-process', () => {
    expect(ids(connectableTree(tree, true))).toEqual(['end']);
  });

  it('offers only catch events after an event-based gateway', () => {
    const mixed = [folder('events', el('timer', 'timerEvent'), el('end', 'endEvent')), folder('tasks', el('task', 'userTask'))];
    const result = connectableTree(mixed, false, offeredAfter('eventBasedGateway', DEFAULT_VALIDATION_CONFIG));
    expect(result.map((f) => f.id)).toEqual(['events']);
    expect(ids(result)).toEqual(['timer']);
    expect(offeredAfter('exclusiveGateway', DEFAULT_VALIDATION_CONFIG)).toBeNull();
  });

  it('searches across folders', () => {
    expect(ids(filterPaletteNodes(tree, ' SUB '))).toEqual(['sub']);
    expect(filterPaletteNodes(tree, 'nothing')).toEqual([]);
  });
});

describe('placeConnectedElement', () => {
  const source = { x: 0, y: 300, width: 200, height: 60 };
  const size = { width: 200, height: 60 };
  const place = (side: 'right' | 'top' | 'bottom', obstacles = [] as (typeof source)[], frame?: { width: number; height: number }) =>
    placeConnectedElement({ source, size, side, obstacles, frame });

  it('places the element on the chosen side', () => {
    expect(place('right').position).toEqual({ x: 300, y: 300 });
    expect(place('top').position).toEqual({ x: 0, y: 160 });
    expect(place('bottom').position).toEqual({ x: 0, y: 440 });
  });

  it('avoids taken spots', () => {
    expect(place('right', [{ x: 300, y: 300, ...size }]).position).toEqual({ x: 300, y: 400 });
    expect(place('bottom', [{ x: 0, y: 440, ...size }]).position).toEqual({ x: 240, y: 440 });
  });

  it('snaps to the grid', () => {
    const { position } = placeConnectedElement({ source: { ...source, x: 7 }, size, side: 'right', obstacles: [], snap: true });
    expect(position).toEqual({ x: 300, y: 300 });
  });

  it('grows a frame only when needed', () => {
    expect(place('right', [], { width: 400, height: 400 }).frameSize).toEqual({ width: 540, height: 400 });
    expect(place('bottom', [], { width: 800, height: 400 }).frameSize).toEqual({ width: 800, height: 540 });
  });

  it('falls back to the right when a frame has no room above', () => {
    const result = placeConnectedElement({ source: { ...source, y: 80 }, size, side: 'top', obstacles: [], frame: { width: 800, height: 400 } });
    expect(result.side).toBe('right');
    expect(result.position).toEqual({ x: 300, y: 80 });
  });
});
