import {
  renderedSize,
  SUB_PROCESS_TITLE_HEIGHT,
  type BpmnDiagram,
  type BpmnNode,
  type Size,
} from '../model';
import { computeDefaultWaypoints } from './waypoints';

/** Gap kept between cards after an import spreads overlapping shapes. */
const GAP = 40;
const FRAME_PADDING = 40;

function visualSize(node: BpmnNode): Size {
  if (node.type === 'subProcess') {
    return { ...node.size };
  }
  const drawn = renderedSize(node.type);
  let width = Math.max(node.size.width, drawn.width);
  const height = Math.max(node.size.height, drawn.height);
  // Start and end pills grow with the label, past the short placement width.
  if ((node.type === 'startEvent' || node.type === 'endEvent') && node.name.trim()) {
    width = Math.max(width, 56 + node.name.trim().length * 8);
  }
  return { width, height };
}

function collides(a: BpmnNode, b: BpmnNode): boolean {
  return (
    a.position.x < b.position.x + b.size.width + GAP &&
    a.position.x + a.size.width + GAP > b.position.x &&
    a.position.y < b.position.y + b.size.height + GAP &&
    a.position.y + a.size.height + GAP > b.position.y
  );
}

function separate(nodes: BpmnNode[], originX: Map<string, number>): boolean {
  let moved = false;
  const ordered = [...nodes].sort(
    (a, b) => a.position.x - b.position.x || a.position.y - b.position.y || a.id.localeCompare(b.id),
  );

  for (let i = 0; i < ordered.length; i++) {
    for (let j = i + 1; j < ordered.length; j++) {
      const first = ordered[i];
      const second = ordered[j];
      if (!collides(first, second)) continue;

      const firstOrigin = originX.get(first.id) ?? first.position.x;
      const secondOrigin = originX.get(second.id) ?? second.position.x;
      const left = firstOrigin <= secondOrigin ? first : second;
      const right = left === first ? second : first;
      const leftOrigin = originX.get(left.id) ?? left.position.x;
      const rightOrigin = originX.get(right.id) ?? right.position.x;
      // Nodes that share a column are a vertical branch. Everything else keeps
      // the imported left-to-right order, so a widened gateway stays left of its tasks.
      if (Math.abs(leftOrigin - rightOrigin) <= 24) {
        const upper = left.position.y <= right.position.y ? left : right;
        const lower = upper === left ? right : left;
        const nextY = Math.round(upper.position.y + upper.size.height + GAP);
        if (lower.position.y < nextY) {
          lower.position.y = nextY;
          moved = true;
        }
      } else {
        const nextX = Math.round(left.position.x + left.size.width + GAP);
        if (right.position.x < nextX) {
          right.position.x = nextX;
          moved = true;
        }
      }
    }
  }

  return moved;
}

function spread(nodes: BpmnNode[]): boolean {
  const originX = new Map(nodes.map((node) => [node.id, node.position.x]));
  let changed = false;
  const passes = Math.max(8, nodes.length * nodes.length);
  for (let pass = 0; pass < passes; pass++) {
    if (!separate(nodes, originX)) return changed;
    changed = true;
  }
  return changed;
}

function fitChildren(frame: BpmnNode, children: BpmnNode[]): boolean {
  if (children.length === 0) return false;

  let changed = false;
  const minX = Math.min(...children.map((child) => child.position.x));
  const minY = Math.min(...children.map((child) => child.position.y));
  const shiftX = Math.max(0, frame.position.x + FRAME_PADDING - minX);
  const shiftY = Math.max(0, frame.position.y + SUB_PROCESS_TITLE_HEIGHT + FRAME_PADDING - minY);
  if (shiftX > 0 || shiftY > 0) {
    for (const child of children) {
      child.position.x = Math.round(child.position.x + shiftX);
      child.position.y = Math.round(child.position.y + shiftY);
    }
    changed = true;
  }

  const maxX = Math.max(...children.map((child) => child.position.x + child.size.width));
  const maxY = Math.max(...children.map((child) => child.position.y + child.size.height));
  const width = Math.max(frame.size.width, Math.ceil(maxX + FRAME_PADDING - frame.position.x));
  const height = Math.max(frame.size.height, Math.ceil(maxY + FRAME_PADDING - frame.position.y));
  if (width !== frame.size.width || height !== frame.size.height) {
    frame.size = { width, height };
    changed = true;
  }
  return changed;
}

/**
 * Classic BPMN diagrams store small event and task shapes. The canvas draws larger cards,
 * so imported shapes grow to that size and overlapping elements move apart.
 * Diagrams already laid out for the editor stay where they are.
 */
export function layoutImportedDiagram(diagram: BpmnDiagram): BpmnDiagram {
  const nodes = diagram.nodes.map((node) => ({
    ...node,
    position: { ...node.position },
    size: visualSize(node),
    properties: { ...node.properties },
  }));
  const byParent = new Map<string | undefined, BpmnNode[]>();
  for (const node of nodes) {
    const key = node.parentId;
    const group = byParent.get(key) ?? [];
    group.push(node);
    byParent.set(key, group);
  }

  let changed = nodes.some((node, index) => {
    const before = diagram.nodes[index];
    return node.size.width !== before.size.width || node.size.height !== before.size.height;
  });

  for (const frame of nodes.filter((node) => node.type === 'subProcess')) {
    const children = byParent.get(frame.id) ?? [];
    if (spread(children)) changed = true;
    if (fitChildren(frame, children)) changed = true;
  }

  const frames = nodes.filter((node) => node.type === 'subProcess');
  const frameOrigin = new Map(frames.map((frame) => [frame.id, { ...frame.position }]));
  if (spread(byParent.get(undefined) ?? [])) changed = true;

  // Child positions are absolute, so a frame that moved takes its children with it.
  for (const frame of frames) {
    const origin = frameOrigin.get(frame.id);
    if (!origin) continue;
    const dx = frame.position.x - origin.x;
    const dy = frame.position.y - origin.y;
    if (dx === 0 && dy === 0) continue;
    for (const child of byParent.get(frame.id) ?? []) {
      child.position.x = Math.round(child.position.x + dx);
      child.position.y = Math.round(child.position.y + dy);
    }
    changed = true;
  }

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = changed
    ? diagram.edges.map((edge) => {
        const source = byId.get(edge.source);
        const target = byId.get(edge.target);
        if (!source || !target) return edge;
        return { ...edge, waypoints: computeDefaultWaypoints(source, target) };
      })
    : diagram.edges;

  return { ...diagram, nodes, edges };
}
