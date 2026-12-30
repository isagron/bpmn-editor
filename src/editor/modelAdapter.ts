import { MarkerType } from '@xyflow/react';
import {
  getNodeDescriptor,
  type BpmnDiagram,
  type BpmnEdge,
  type BpmnNode,
  type BpmnNodeType,
  type Point,
  type ProcessMeta,
} from '@/model';
import type { FlowBpmnEdge, FlowBpmnNode } from './types';

/** Anything with an ID and an optional parent, for ordering containment trees. */
interface Containable {
  id: string;
  parentId?: string;
}

/**
 * Returns the items with every parent before its children (React Flow needs this, and so does
 * the order in which BPMN elements are read). Otherwise keeps the original order.
 */
export function sortParentsFirst<T extends Containable>(items: T[]): T[] {
  const parentOf = new Map(items.map((item) => [item.id, item.parentId]));

  const depthOf = (item: T): number => {
    let depth = 0;
    let parent = item.parentId;
    // The step limit guards against a cycle in corrupted data.
    while (parent !== undefined && parentOf.has(parent) && depth <= items.length) {
      depth += 1;
      parent = parentOf.get(parent);
    }
    return depth;
  };

  return items
    .map((item, index) => ({ item, index, depth: depthOf(item) }))
    .sort((a, b) => a.depth - b.depth || a.index - b.index)
    .map(({ item }) => item);
}

/**
 * Converts one model node to a React Flow node. `parentPosition` is the absolute position of
 * the containing frame. Children get a position relative to it, as React Flow expects (OQ-8).
 */
export function toFlowNode(node: BpmnNode, parentPosition?: Point): FlowBpmnNode {
  const flowNode: FlowBpmnNode = {
    id: node.id,
    type: node.type,
    position: parentPosition
      ? { x: node.position.x - parentPosition.x, y: node.position.y - parentPosition.y }
      : { ...node.position },
    data: {
      name: node.name,
      size: { ...node.size },
      properties: { ...node.properties },
      ...(node.hostRef ? { hostRef: node.hostRef } : {}),
    },
  };

  if (node.parentId && parentPosition) {
    flowNode.parentId = node.parentId;
    // Children stay inside their frame while dragged (R11.5).
    flowNode.extent = 'parent';
  }

  if (node.type === 'subProcess') {
    // Frames are group nodes with an explicit size, so React Flow needs width and height.
    flowNode.width = node.size.width;
    flowNode.height = node.size.height;
  }

  return flowNode;
}

export function diagramToFlow(diagram: BpmnDiagram): {
  nodes: FlowBpmnNode[];
  edges: FlowBpmnEdge[];
} {
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]));
  const nodes: FlowBpmnNode[] = sortParentsFirst(diagram.nodes).map((node) => {
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    return toFlowNode(node, parent?.position);
  });

  const edges: FlowBpmnEdge[] = diagram.edges.map((edge) => ({
    id: edge.id,
    type: 'sequenceFlow',
    source: edge.source,
    target: edge.target,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 16,
      height: 16,
    },
    data: {
      name: edge.name,
      conditionExpression: edge.conditionExpression,
      isDefault: edge.isDefault,
      waypoints: edge.waypoints,
    },
  }));

  return { nodes, edges };
}

/**
 * Gives nodes that carry a `hostRef` the color of their palette entry. The color is not part of
 * the BPMN file, so it is looked up again after an import. Unknown host refs keep the type look.
 */
export function applyHostRefAccents(
  nodes: FlowBpmnNode[],
  colorByHostRef: Map<string, string>,
): FlowBpmnNode[] {
  return nodes.map((node) => {
    const color = node.data.hostRef ? colorByHostRef.get(node.data.hostRef) : undefined;
    return color ? { ...node, data: { ...node.data, accentColor: color } } : node;
  });
}

/**
 * Absolute diagram position of a React Flow node. Relative positions are added up through
 * every containing frame.
 */
export function absolutePositionOf(node: FlowBpmnNode, byId: Map<string, FlowBpmnNode>): Point {
  let x = node.position.x;
  let y = node.position.y;
  let parentId = node.parentId;
  const visited = new Set<string>([node.id]);

  while (parentId !== undefined && byId.has(parentId) && !visited.has(parentId)) {
    visited.add(parentId);
    const parent = byId.get(parentId)!;
    x += parent.position.x;
    y += parent.position.y;
    parentId = parent.parentId;
  }

  return { x, y };
}

/** Absolute center of a node, or null when no node has that id. */
export function centerOfNode(nodes: FlowBpmnNode[], id: string): Point | null {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const node = byId.get(id);
  if (!node) return null;
  const position = absolutePositionOf(node, byId);
  const size = node.data.size ?? getNodeDescriptor((node.type ?? 'serviceTask') as BpmnNodeType).defaultSize;
  return {
    x: position.x + (node.measured?.width ?? size.width) / 2,
    y: position.y + (node.measured?.height ?? size.height) / 2,
  };
}

export function flowToDiagram(
  process: ProcessMeta,
  nodes: FlowBpmnNode[],
  edges: FlowBpmnEdge[],
): BpmnDiagram {
  const byId = new Map(nodes.map((node) => [node.id, node]));

  const modelNodes: BpmnNode[] = nodes.map((node) => {
    const type = (node.type ?? 'serviceTask') as BpmnNodeType;
    const descriptor = getNodeDescriptor(type);
    const absolute = absolutePositionOf(node, byId);
    const modelNode: BpmnNode = {
      id: node.id,
      type,
      name: node.data.name ?? '',
      position: {
        x: Math.round(absolute.x),
        y: Math.round(absolute.y),
      },
      size: node.data.size ? { ...node.data.size } : { ...descriptor.defaultSize },
      properties: { ...(node.data.properties ?? {}) },
    };
    if (node.parentId && byId.has(node.parentId)) {
      modelNode.parentId = node.parentId;
    }
    if (node.data.hostRef) {
      modelNode.hostRef = node.data.hostRef;
    }
    return modelNode;
  });

  const modelEdges: BpmnEdge[] = edges.map((edge) => {
    const result: BpmnEdge = {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      name: edge.data?.name ?? '',
    };
    if (edge.data?.conditionExpression) {
      result.conditionExpression = edge.data.conditionExpression;
    }
    if (edge.data?.isDefault) {
      result.isDefault = true;
    }
    if (edge.data?.waypoints && edge.data.waypoints.length >= 2) {
      result.waypoints = edge.data.waypoints;
    }
    return result;
  });

  return {
    process: { ...process },
    nodes: modelNodes,
    edges: modelEdges,
  };
}
