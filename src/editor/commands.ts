import { getNodeDescriptor, type BpmnNodeType, type ProcessMeta } from '@/model';
import type { CanvasEvent, SelectionIds } from '@/events';
import type { EditorSnapshot, FlowBpmnEdge, FlowBpmnNode } from './types';

/**
 * Diagram edits shared by the properties panel and the host commands. Pure functions over an
 * editor snapshot: they return the next snapshot or an error, and never touch React state.
 */

export type CommandErrorCode =
  | 'not_found'
  | 'duplicate_id'
  | 'invalid_id'
  | 'type_locked'
  | 'invalid_type'
  | 'invalid_property'
  | 'not_cloneable';

export interface CommandError {
  code: CommandErrorCode;
  message: string;
}

export type CommandResult = { ok: true } | { ok: false; error: CommandError };

export type CommandOutcome = { ok: true; next: EditorSnapshot } | { ok: false; error: CommandError };

export interface ElementPatch {
  id?: string;
  name?: string;
  type?: BpmnNodeType;
  /** Merged into the current properties. A key set to `undefined` is removed. */
  properties?: Record<string, unknown>;
}

export interface ConnectionPatch {
  id?: string;
  name?: string;
  conditionExpression?: string;
  isDefault?: boolean;
}

export interface ProcessPatch {
  id?: string;
  name?: string;
  isExecutable?: boolean;
  targetNamespace?: string;
}

const XML_ID_PATTERN = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

/** Standard BPMN properties each element type stores. Types not listed store none. */
const PROPERTY_KEYS: Partial<Record<BpmnNodeType, string[]>> = {
  timerEvent: ['duration'],
  scheduleEvent: ['dateTime'],
  messageEvent: ['messageName'],
  callActivity: ['calledElement'],
};

function fail(code: CommandErrorCode, message: string): { ok: false; error: CommandError } {
  return { ok: false, error: { code, message } };
}

export function isValidXmlId(id: string): boolean {
  return XML_ID_PATTERN.test(id);
}

export function collectSnapshotIds(snapshot: EditorSnapshot): Set<string> {
  const ids = new Set<string>([snapshot.process.id]);
  for (const node of snapshot.nodes) ids.add(node.id);
  for (const edge of snapshot.edges) ids.add(edge.id);
  return ids;
}

/** Checks a new id for an element, a connection, or the process. */
export function checkNewId(
  rawId: string,
  currentId: string,
  existingIds: Set<string>,
): CommandError | null {
  const id = rawId.trim();
  if (!id || !isValidXmlId(id)) {
    return {
      code: 'invalid_id',
      message: `"${rawId}" is not a valid id. Start with a letter or "_", then use letters, digits, "_", "." or "-".`,
    };
  }
  if (id !== currentId && existingIds.has(id)) {
    return { code: 'duplicate_id', message: `The id "${id}" is already used.` };
  }
  return null;
}

/**
 * Renames an element and every reference to it: the source and target of its flows and the
 * parent of the elements inside it.
 */
export function renameElementId(
  nodes: FlowBpmnNode[],
  edges: FlowBpmnEdge[],
  oldId: string,
  newId: string,
): { nodes: FlowBpmnNode[]; edges: FlowBpmnEdge[] } {
  if (oldId === newId) return { nodes, edges };
  return {
    nodes: nodes.map((node) => {
      if (node.id === oldId) return { ...node, id: newId };
      if (node.parentId === oldId) return { ...node, parentId: newId };
      return node;
    }),
    edges: edges.map((edge) =>
      edge.source === oldId || edge.target === oldId
        ? {
            ...edge,
            source: edge.source === oldId ? newId : edge.source,
            target: edge.target === oldId ? newId : edge.target,
          }
        : edge,
    ),
  };
}

/** Renames a connection. A gateway's default flow is a flag on the flow, so it follows. */
export function renameConnectionId(edges: FlowBpmnEdge[], oldId: string, newId: string): FlowBpmnEdge[] {
  if (oldId === newId) return edges;
  return edges.map((edge) => (edge.id === oldId ? { ...edge, id: newId } : edge));
}

function isTaskType(type: BpmnNodeType): boolean {
  return getNodeDescriptor(type).category === 'tasks';
}

export function updateElement(snapshot: EditorSnapshot, id: string, patch: ElementPatch): CommandOutcome {
  const node = snapshot.nodes.find((n) => n.id === id);
  if (!node) return fail('not_found', `No element with id "${id}".`);
  const currentType = (node.type ?? 'serviceTask') as BpmnNodeType;

  let nextType = currentType;
  if (patch.type !== undefined && patch.type !== currentType) {
    if (node.data.hostRef) {
      return fail('type_locked', `The type of "${id}" is fixed by its host ref "${node.data.hostRef}".`);
    }
    if (!isTaskType(currentType) || !isTaskType(patch.type)) {
      return fail('invalid_type', 'Only a task can change type, and only to another task type.');
    }
    nextType = patch.type;
  }

  let nextProperties = node.data.properties;
  if (patch.properties !== undefined) {
    const allowed = PROPERTY_KEYS[nextType] ?? [];
    const unknownKey = Object.keys(patch.properties).find((key) => !allowed.includes(key));
    if (unknownKey !== undefined) {
      return fail(
        'invalid_property',
        `"${unknownKey}" is not a property of ${getNodeDescriptor(nextType).label}.`,
      );
    }
    nextProperties = { ...node.data.properties };
    for (const [key, value] of Object.entries(patch.properties)) {
      if (value === undefined) delete nextProperties[key];
      else nextProperties[key] = value;
    }
  }

  let nextId = id;
  if (patch.id !== undefined) {
    const error = checkNewId(patch.id, id, collectSnapshotIds(snapshot));
    if (error) return { ok: false, error };
    nextId = patch.id.trim();
  }

  const updatedNodes = snapshot.nodes.map((n) =>
    n.id === id
      ? {
          ...n,
          type: nextType,
          data: {
            ...n.data,
            name: patch.name !== undefined ? patch.name : n.data.name,
            properties: nextProperties,
          },
        }
      : n,
  );
  const renamed = renameElementId(updatedNodes, snapshot.edges, id, nextId);
  return { ok: true, next: { ...snapshot, nodes: renamed.nodes, edges: renamed.edges } };
}

export function updateConnection(
  snapshot: EditorSnapshot,
  id: string,
  patch: ConnectionPatch,
): CommandOutcome {
  const target = snapshot.edges.find((e) => e.id === id);
  if (!target) return fail('not_found', `No connection with id "${id}".`);

  let nextId = id;
  if (patch.id !== undefined) {
    const error = checkNewId(patch.id, id, collectSnapshotIds(snapshot));
    if (error) return { ok: false, error };
    nextId = patch.id.trim();
  }

  const edges = snapshot.edges.map((edge): FlowBpmnEdge => {
    if (edge.id === id) {
      return {
        ...edge,
        data: {
          ...edge.data,
          name: patch.name !== undefined ? patch.name : (edge.data?.name ?? ''),
          conditionExpression:
            'conditionExpression' in patch ? patch.conditionExpression : edge.data?.conditionExpression,
          isDefault: 'isDefault' in patch ? patch.isDefault : edge.data?.isDefault,
        },
      };
    }
    // A gateway has one default flow, so setting a new one clears the previous one.
    if (patch.isDefault && edge.source === target.source && edge.data?.isDefault) {
      return { ...edge, data: { ...edge.data, name: edge.data?.name ?? '', isDefault: false } };
    }
    return edge;
  });

  return { ok: true, next: { ...snapshot, edges: renameConnectionId(edges, id, nextId) } };
}

export function updateProcess(snapshot: EditorSnapshot, patch: ProcessPatch): CommandOutcome {
  const next: ProcessMeta = { ...snapshot.process };
  if (patch.id !== undefined) {
    const error = checkNewId(patch.id, snapshot.process.id, collectSnapshotIds(snapshot));
    if (error) return { ok: false, error };
    next.id = patch.id.trim();
  }
  if (patch.name !== undefined) next.name = patch.name;
  if (patch.isExecutable !== undefined) next.isExecutable = patch.isExecutable;
  if (patch.targetNamespace !== undefined) next.targetNamespace = patch.targetNamespace;
  return { ok: true, next: { ...snapshot, process: next } };
}

/** Sets React Flow's `selected` flag so exactly the given ids are selected. Unknown ids are skipped. */
export function applySelection(snapshot: EditorSnapshot, selection: SelectionIds): EditorSnapshot {
  const elementIds = new Set(selection.elementIds);
  const connectionIds = new Set(selection.connectionIds);
  const nodes = snapshot.nodes.map((node) => {
    const selected = elementIds.has(node.id);
    return Boolean(node.selected) === selected ? node : { ...node, selected };
  });
  const edges = snapshot.edges.map((edge) => {
    const selected = connectionIds.has(edge.id);
    return Boolean(edge.selected) === selected ? edge : { ...edge, selected };
  });
  return { ...snapshot, nodes, edges };
}

/** Follows the id changes among `events`, so a renamed element or flow stays selected. */
export function carrySelection(selection: SelectionIds, events: CanvasEvent[]): SelectionIds {
  const elementRenames = new Map<string, string>();
  const connectionRenames = new Map<string, string>();
  for (const event of events) {
    if (event.type === 'element.idChanged') elementRenames.set(event.detail.oldId, event.detail.newId);
    if (event.type === 'connection.idChanged') connectionRenames.set(event.detail.oldId, event.detail.newId);
  }
  if (elementRenames.size === 0 && connectionRenames.size === 0) return selection;
  return {
    elementIds: selection.elementIds.map((id) => elementRenames.get(id) ?? id),
    connectionIds: selection.connectionIds.map((id) => connectionRenames.get(id) ?? id),
  };
}

export function selectIds(snapshot: EditorSnapshot, selection: Partial<SelectionIds>): CommandOutcome {
  const elementIds = selection.elementIds ?? [];
  const connectionIds = selection.connectionIds ?? [];
  const missing =
    elementIds.find((id) => !snapshot.nodes.some((n) => n.id === id)) ??
    connectionIds.find((id) => !snapshot.edges.some((e) => e.id === id));
  if (missing !== undefined) return fail('not_found', `No element or connection with id "${missing}".`);
  return { ok: true, next: applySelection(snapshot, { elementIds, connectionIds }) };
}
