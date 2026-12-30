import { countFlows, hasGatewayMode, resolveGatewayMode, type BpmnNodeType, type ProcessMeta } from '@/model';
import type {
  ConnectionSnapshot,
  DiagramReplacedDetail,
  ElementSnapshot,
  SelectionIds,
  StructuralSnapshot,
} from './types';

/** Minimal node shape needed to build a structural snapshot. Avoids importing React Flow. */
export interface SnapshotNodeInput {
  id: string;
  type?: string | null;
  position: { x: number; y: number };
  parentId?: string;
  selected?: boolean;
  data: {
    name: string;
    size: { width: number; height: number };
    properties: Record<string, unknown>;
    hostRef?: string;
  };
}

export interface SnapshotEdgeInput {
  id: string;
  source: string;
  target: string;
  selected?: boolean;
  data?: {
    name?: string;
    conditionExpression?: string;
    isDefault?: boolean;
  } | null;
}

/**
 * Maps an editor node type to its BPMN element name. `src/events` does not import the BPMN
 * converters, so the editor passes this in.
 */
export type BpmnTypeResolver = (nodeType: BpmnNodeType) => string;

const defaultBpmnTypeOf: BpmnTypeResolver = (nodeType) =>
  `bpmn:${nodeType.charAt(0).toUpperCase()}${nodeType.slice(1)}`;

export function toElementSnapshot(
  node: SnapshotNodeInput,
  bpmnTypeOf: BpmnTypeResolver = defaultBpmnTypeOf,
  edges: readonly SnapshotEdgeInput[] = [],
): ElementSnapshot {
  return buildElement(node, bpmnTypeOf, () => countFlows(edges));
}

function toElementSnapshots(
  nodes: SnapshotNodeInput[],
  edges: SnapshotEdgeInput[],
  bpmnTypeOf: BpmnTypeResolver = defaultBpmnTypeOf,
): ElementSnapshot[] {
  let counts: ReturnType<typeof countFlows> | undefined;
  const getCounts = () => (counts ??= countFlows(edges));
  return nodes.map((node) => buildElement(node, bpmnTypeOf, getCounts));
}

function buildElement(
  node: SnapshotNodeInput,
  bpmnTypeOf: BpmnTypeResolver,
  counts: () => ReturnType<typeof countFlows>,
): ElementSnapshot {
  const type = (node.type ?? 'serviceTask') as BpmnNodeType;
  const element: ElementSnapshot = {
    id: node.id,
    type,
    bpmnType: bpmnTypeOf(type),
    hostRef: node.data.hostRef ?? null,
    name: node.data.name ?? '',
    position: { x: node.position.x, y: node.position.y },
    size: { ...node.data.size },
    properties: { ...(node.data.properties ?? {}) },
  };
  if (node.parentId) element.parentId = node.parentId;
  if (hasGatewayMode(type)) {
    element.gatewayMode = resolveGatewayMode(element.properties, counts().incoming(node.id), counts().outgoing(node.id));
  }
  return element;
}

export function toConnectionSnapshot(edge: SnapshotEdgeInput): ConnectionSnapshot {
  const connection: ConnectionSnapshot = {
    id: edge.id,
    name: edge.data?.name ?? '',
    source: edge.source,
    target: edge.target,
  };
  if (edge.data?.conditionExpression !== undefined) {
    connection.conditionExpression = edge.data.conditionExpression;
  }
  if (edge.data?.isDefault !== undefined) {
    connection.isDefault = edge.data.isDefault;
  }
  return connection;
}

export function toStructuralSnapshot(
  nodes: SnapshotNodeInput[],
  edges: SnapshotEdgeInput[],
  process?: ProcessMeta,
  bpmnTypeOf?: BpmnTypeResolver,
): StructuralSnapshot {
  return {
    elements: toElementSnapshots(nodes, edges, bpmnTypeOf),
    connections: edges.map(toConnectionSnapshot),
    ...(process ? { process: { ...process } } : {}),
  };
}

export function toDiagramReplacedDetail(
  process: ProcessMeta,
  nodes: SnapshotNodeInput[],
  edges: SnapshotEdgeInput[],
  bpmnTypeOf?: BpmnTypeResolver,
): DiagramReplacedDetail {
  return {
    process: { ...process },
    elements: toElementSnapshots(nodes, edges, bpmnTypeOf),
    connections: edges.map(toConnectionSnapshot),
  };
}

/** Ids of the selected nodes and edges, in diagram order. */
export function selectionOf(nodes: SnapshotNodeInput[], edges: SnapshotEdgeInput[]): SelectionIds {
  return {
    elementIds: nodes.filter((n) => n.selected).map((n) => n.id),
    connectionIds: edges.filter((e) => e.selected).map((e) => e.id),
  };
}

/** Order does not matter: reordering nodes (for example after a reparent) is not a selection change. */
export function sameSelection(a: SelectionIds, b: SelectionIds): boolean {
  const sameIds = (x: string[], y: string[]) => {
    if (x.length !== y.length) return false;
    const set = new Set(x);
    return y.every((id) => set.has(id));
  };
  return sameIds(a.elementIds, b.elementIds) && sameIds(a.connectionIds, b.connectionIds);
}
