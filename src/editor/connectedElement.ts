import {
  allowsFlowType,
  getNodeDescriptor,
  renderedSize,
  SUB_PROCESS_TITLE_HEIGHT,
  type BpmnNodeType,
  type Point,
  type ResolvedValidationConfig,
  type Size,
} from '@/model';
import type { ResolvedPaletteElement, ResolvedPaletteFolder, ResolvedPaletteNode } from '@/palette';

/** Side of an element on which a new connected element is placed. */
export type ConnectSide = 'right' | 'top' | 'bottom';

export interface Box extends Point, Size {}

const GAP_X = 100;
const GAP_Y = 80;
const SPACING = 40;
const CLEARANCE = 20;
const FRAME_PADDING = 40;
const MAX_TRIES = 50;

/** Whether an element of `type` can follow another element on the canvas. */
export function canFollow(type: BpmnNodeType, insideFrame: boolean): boolean {
  if (!getNodeDescriptor(type).allowIncoming) return false;
  // Frames are top-level only.
  return !(insideFrame && type === 'subProcess');
}

/**
 * Types the menu offers after an element of `sourceType`. An event-based gateway offers only
 * what its outgoing rule accepts, which by default is the catch events. Null offers every type.
 */
export function offeredAfter(
  sourceType: BpmnNodeType | undefined,
  config: ResolvedValidationConfig,
): ((type: BpmnNodeType) => boolean) | null {
  if (sourceType !== 'eventBasedGateway') return null;
  const rules = config.types.eventBasedGateway.outgoing;
  return (type) => allowsFlowType(rules, type);
}

/** The palette tree without elements that cannot follow, and without folders left empty. */
export function connectableTree(
  categories: ResolvedPaletteFolder[],
  insideFrame: boolean,
  offered: ((type: BpmnNodeType) => boolean) | null = null,
): ResolvedPaletteFolder[] {
  const keep = (nodes: ResolvedPaletteNode[]): ResolvedPaletteNode[] =>
    nodes.flatMap((node): ResolvedPaletteNode[] => {
      if (node.kind === 'element') return canFollow(node.nodeType, insideFrame) && (!offered || offered(node.nodeType)) ? [node] : [];
      const children = keep(node.children);
      return children.length > 0 ? [{ ...node, children }] : [];
    });
  return keep(categories) as ResolvedPaletteFolder[];
}

/** Keeps folders whose label or descendants match. A folder that matches keeps all children. */
export function filterPaletteNodes(nodes: ResolvedPaletteNode[], query: string): ResolvedPaletteNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;
  const result: ResolvedPaletteNode[] = [];
  for (const node of nodes) {
    if (node.kind === 'folder') {
      if (node.label.toLowerCase().includes(q)) {
        result.push(node);
        continue;
      }
      const children = filterPaletteNodes(node.children, q);
      if (children.length > 0) result.push({ ...node, children });
      continue;
    }
    if (matchesElement(node, q)) result.push(node);
  }
  return result;
}

function matchesElement(element: ResolvedPaletteElement, q: string): boolean {
  const typeLabel = getNodeDescriptor(element.nodeType).label.toLowerCase();
  return (
    element.label.toLowerCase().includes(q) ||
    typeLabel.includes(q) ||
    (element.defaultName ?? '').toLowerCase().includes(q)
  );
}

export { renderedSize };

function overlaps(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width + CLEARANCE &&
    a.x + a.width + CLEARANCE > b.x &&
    a.y < b.y + b.height + CLEARANCE &&
    a.y + a.height + CLEARANCE > b.y
  );
}

function firstSpot(source: Box, size: Size, side: ConnectSide): Point {
  const centerX = source.x + (source.width - size.width) / 2;
  switch (side) {
    case 'right':
      return { x: source.x + source.width + GAP_X, y: source.y + (source.height - size.height) / 2 };
    case 'top':
      return { x: centerX, y: source.y - GAP_Y - size.height };
    case 'bottom':
      return { x: centerX, y: source.y + source.height + GAP_Y };
  }
}

export interface Placement {
  position: Point;
  /** The side actually used. Differs from the requested one when a frame has no room above. */
  side: ConnectSide;
  /** The frame's size, grown when the new element needs more room. */
  frameSize?: Size;
}

/**
 * Finds a free spot for a new element beside `source`. Coordinates are relative to the
 * container. Inside a frame, the frame grows to the right and down to fit the element.
 */
export function placeConnectedElement({
  source,
  size,
  side,
  obstacles,
  frame,
  snap = false,
}: {
  source: Box;
  size: Size;
  side: ConnectSide;
  obstacles: Box[];
  frame?: Size;
  snap?: boolean;
}): Placement {
  const round = (value: number) => (snap ? Math.round(value / 20) * 20 : Math.round(value));
  const minY = SUB_PROCESS_TITLE_HEIGHT + CLEARANCE;

  const search = (used: ConnectSide): Point | null => {
    const start = firstSpot(source, size, used);
    for (let i = 0; i < MAX_TRIES; i++) {
      let x = start.x;
      let y = start.y;
      if (used === 'right') {
        y += i * (size.height + SPACING);
      } else {
        // Alternate to the right and to the left of the first spot.
        const step = Math.ceil(i / 2) * (size.width + SPACING);
        x += i % 2 === 1 ? step : -step;
      }
      x = round(x);
      y = round(y);
      if (frame) {
        if (y < minY) {
          if (used === 'top') return null;
          y = Math.ceil(minY / 20) * 20;
        }
        if (x < CLEARANCE) {
          if (used === 'right') x = CLEARANCE;
          else if (i === 0) x = CLEARANCE;
          else continue;
        }
      }
      const box = { x, y, ...size };
      if (!obstacles.some((other) => overlaps(box, other)) && !overlaps(box, source)) return { x, y };
    }
    return used === 'top' && frame ? null : { x: round(start.x), y: round(start.y) };
  };

  let used = side;
  let position = search(used);
  if (!position) {
    used = 'right';
    position = search(used)!;
  }
  if (!frame) return { position, side: used };
  const grow = (current: number, needed: number) => (needed > current ? Math.ceil(needed / 20) * 20 : current);
  return {
    position,
    side: used,
    frameSize: {
      width: grow(frame.width, position.x + size.width + FRAME_PADDING),
      height: grow(frame.height, position.y + size.height + FRAME_PADDING),
    },
  };
}
