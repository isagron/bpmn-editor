import type { ProcessMeta } from '@/model';
import { createEventId, createTransactionId } from './ids';
import type {
  CanvasEvent,
  CanvasEventCause,
  ConnectionEndpoint,
  ConnectionSnapshot,
  ElementSnapshot,
  PropertyChange,
  StructuralSnapshot,
} from './types';

function samePoint(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  return a.x === b.x && a.y === b.y;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function cloneElement(element: ElementSnapshot): ElementSnapshot {
  return {
    id: element.id,
    type: element.type,
    bpmnType: element.bpmnType,
    hostRef: element.hostRef,
    name: element.name,
    position: { ...element.position },
    size: { ...element.size },
    properties: { ...element.properties },
    ...(element.parentId !== undefined ? { parentId: element.parentId } : {}),
    ...(element.gatewayMode !== undefined ? { gatewayMode: element.gatewayMode } : {}),
  };
}

function cloneConnection(connection: ConnectionSnapshot): ConnectionSnapshot {
  const result: ConnectionSnapshot = {
    id: connection.id,
    name: connection.name,
    source: connection.source,
    target: connection.target,
  };
  if (connection.conditionExpression !== undefined) {
    result.conditionExpression = connection.conditionExpression;
  }
  if (connection.isDefault !== undefined) {
    result.isDefault = connection.isDefault;
  }
  return result;
}

/**
 * An id that disappeared and an id that appeared with the same type, stored position and
 * parent are treated as an id change, not a remove plus an add.
 */
function findPairedElement(
  removed: ElementSnapshot,
  added: ElementSnapshot[],
  used: Set<string>,
  mapId: (id: string | undefined) => string | undefined,
): ElementSnapshot | undefined {
  return added.find(
    (candidate) =>
      !used.has(candidate.id) &&
      samePoint(candidate.position, removed.position) &&
      (candidate.parentId ?? undefined) === mapId(removed.parentId) &&
      candidate.type === removed.type,
  );
}

function findPairedConnection(
  removed: ConnectionSnapshot,
  added: ConnectionSnapshot[],
  used: Set<string>,
  mapId: (id: string | undefined) => string | undefined,
): ConnectionSnapshot | undefined {
  return added.find(
    (candidate) =>
      !used.has(candidate.id) &&
      candidate.source === mapId(removed.source) &&
      candidate.target === mapId(removed.target),
  );
}

function elementChanges(before: ElementSnapshot, after: ElementSnapshot): PropertyChange[] {
  const changes: PropertyChange[] = [];
  if (before.name !== after.name) {
    changes.push({ key: 'name', oldValue: before.name, newValue: after.name });
  }
  if (before.type !== after.type) {
    changes.push({ key: 'type', oldValue: before.type, newValue: after.type });
  }
  const keys = new Set([...Object.keys(before.properties), ...Object.keys(after.properties)]);
  for (const key of keys) {
    const oldValue = before.properties[key];
    const newValue = after.properties[key];
    if (!sameValue(oldValue, newValue)) {
      changes.push({ key, oldValue, newValue });
    }
  }
  return changes;
}

/** An empty condition and no condition are the same; so are `false` and no default flag. */
function normalizedCondition(connection: ConnectionSnapshot): string | undefined {
  return connection.conditionExpression ? connection.conditionExpression : undefined;
}

function connectionChanges(before: ConnectionSnapshot, after: ConnectionSnapshot): PropertyChange[] {
  const changes: PropertyChange[] = [];
  if (before.name !== after.name) {
    changes.push({ key: 'name', oldValue: before.name, newValue: after.name });
  }
  const oldCondition = normalizedCondition(before);
  const newCondition = normalizedCondition(after);
  if (oldCondition !== newCondition) {
    changes.push({ key: 'conditionExpression', oldValue: oldCondition, newValue: newCondition });
  }
  const oldDefault = before.isDefault === true;
  const newDefault = after.isDefault === true;
  if (oldDefault !== newDefault) {
    changes.push({ key: 'isDefault', oldValue: oldDefault, newValue: newDefault });
  }
  return changes;
}

const PROCESS_KEYS: (keyof ProcessMeta)[] = ['id', 'name', 'isExecutable', 'targetNamespace'];

function processChanges(before: ProcessMeta, after: ProcessMeta): PropertyChange[] {
  return PROCESS_KEYS.filter((key) => before[key] !== after[key]).map((key) => ({
    key,
    oldValue: before[key],
    newValue: after[key],
  }));
}

/**
 * Returns the catalog events for one committed change. Order:
 * element.idChanged, connection.idChanged, connection.removed, element.removed,
 * element.parentChanged, element.moved, element.propertiesChanged,
 * connection.propertiesChanged, process.propertiesChanged, element.added, connection.added.
 * Id changes come first so every later event in the batch uses the new ids.
 */
export function diffSnapshots(
  before: StructuralSnapshot,
  after: StructuralSnapshot,
  cause: CanvasEventCause = 'edit',
  transactionId: string = createTransactionId(),
  timestamp: string = new Date().toISOString(),
): CanvasEvent[] {
  const beforeElements = new Map(before.elements.map((e) => [e.id, e]));
  const afterElements = new Map(after.elements.map((e) => [e.id, e]));
  const beforeConnections = new Map(before.connections.map((c) => [c.id, c]));
  const afterConnections = new Map(after.connections.map((c) => [c.id, c]));

  const removedElements = before.elements.filter((e) => !afterElements.has(e.id));
  const addedElements = after.elements.filter((e) => !beforeElements.has(e.id));
  const removedConnections = before.connections.filter((c) => !afterConnections.has(c.id));
  const addedConnections = after.connections.filter((c) => !beforeConnections.has(c.id));

  // Element id changes. A renamed frame changes its children's parent id, so pairing maps
  // a removed element's parent through the renames found so far (frames come first).
  const renamedElements = new Map<string, string>();
  const mapId = (id: string | undefined) => (id === undefined ? undefined : (renamedElements.get(id) ?? id));
  const elementPairs: [ElementSnapshot, ElementSnapshot][] = [];
  const pairedAddedElementIds = new Set<string>();
  for (const removed of removedElements) {
    const pair = findPairedElement(removed, addedElements, pairedAddedElementIds, mapId);
    if (pair) {
      renamedElements.set(removed.id, pair.id);
      pairedAddedElementIds.add(pair.id);
      elementPairs.push([removed, pair]);
    }
  }

  // Same connection id with a new source or target counts as remove + add (insert-on-edge
  // reuses the id). An endpoint that only follows an element rename is not a rewire.
  const rewiredBefore: ConnectionSnapshot[] = [];
  const rewiredAfter: ConnectionSnapshot[] = [];
  const keptConnectionPairs: [ConnectionSnapshot, ConnectionSnapshot][] = [];
  for (const beforeConnection of before.connections) {
    const afterConnection = afterConnections.get(beforeConnection.id);
    if (!afterConnection) continue;
    if (
      mapId(beforeConnection.source) !== afterConnection.source ||
      mapId(beforeConnection.target) !== afterConnection.target
    ) {
      rewiredBefore.push(beforeConnection);
      rewiredAfter.push(afterConnection);
    } else {
      keptConnectionPairs.push([beforeConnection, afterConnection]);
    }
  }

  const connectionPairs: [ConnectionSnapshot, ConnectionSnapshot][] = [];
  const pairedRemovedConnectionIds = new Set<string>();
  const pairedAddedConnectionIds = new Set<string>();
  for (const removed of removedConnections) {
    const pair = findPairedConnection(removed, addedConnections, pairedAddedConnectionIds, mapId);
    if (pair) {
      pairedRemovedConnectionIds.add(removed.id);
      pairedAddedConnectionIds.add(pair.id);
      connectionPairs.push([removed, pair]);
    }
  }

  const incoming = new Map<string, string[]>();
  const outgoing = new Map<string, string[]>();
  const index = (map: Map<string, string[]>, key: string, id: string) => {
    const list = map.get(key);
    if (list) list.push(id);
    else map.set(key, [id]);
  };
  for (const connection of after.connections) {
    index(outgoing, connection.source, connection.id);
    index(incoming, connection.target, connection.id);
  }

  /** `beforeId` is true when `id` comes from the earlier snapshot. */
  const endpoint = (id: string, beforeId: boolean): ConnectionEndpoint | null => {
    const current = afterElements.get(beforeId ? (renamedElements.get(id) ?? id) : id);
    if (current) {
      return {
        element: cloneElement(current),
        removed: false,
        incoming: [...(incoming.get(current.id) ?? [])],
        outgoing: [...(outgoing.get(current.id) ?? [])],
      };
    }
    const gone = beforeId ? beforeElements.get(id) : undefined;
    return gone ? { element: cloneElement(gone), removed: true, incoming: [], outgoing: [] } : null;
  };

  const events: CanvasEvent[] = [];
  const base = { cause, transactionId, timestamp };

  for (const [removed, added] of elementPairs) {
    events.push({
      ...base,
      id: createEventId(),
      type: 'element.idChanged',
      detail: { oldId: removed.id, newId: added.id, hostRef: added.hostRef },
    });
  }

  for (const [removed, added] of connectionPairs) {
    events.push({
      ...base,
      id: createEventId(),
      type: 'connection.idChanged',
      detail: { oldId: removed.id, newId: added.id },
    });
  }

  for (const connection of [...removedConnections, ...rewiredBefore]) {
    if (pairedRemovedConnectionIds.has(connection.id)) continue;
    events.push({
      ...base,
      id: createEventId(),
      type: 'connection.removed',
      detail: {
        connection: cloneConnection(connection),
        source: endpoint(connection.source, true),
        target: endpoint(connection.target, true),
      },
    });
  }

  for (const element of removedElements) {
    if (renamedElements.has(element.id)) continue;
    events.push({
      ...base,
      id: createEventId(),
      type: 'element.removed',
      detail: { element: cloneElement(element) },
    });
  }

  // Elements present on both sides, matched by id or through an id change.
  const keptElementPairs: [ElementSnapshot, ElementSnapshot][] = [];
  for (const afterElement of after.elements) {
    const beforeElement = beforeElements.get(afterElement.id);
    if (beforeElement) keptElementPairs.push([beforeElement, afterElement]);
  }
  keptElementPairs.push(...elementPairs);

  for (const [beforeElement, afterElement] of keptElementPairs) {
    const prevParent = mapId(beforeElement.parentId);
    const nextParent = afterElement.parentId;
    if ((prevParent ?? undefined) !== (nextParent ?? undefined)) {
      events.push({
        ...base,
        id: createEventId(),
        type: 'element.parentChanged',
        detail: {
          elementId: afterElement.id,
          ...(beforeElement.parentId !== undefined ? { previousParentId: prevParent } : {}),
          ...(nextParent !== undefined ? { nextParentId: nextParent } : {}),
        },
      });
    }
  }

  for (const [beforeElement, afterElement] of keptElementPairs) {
    if (!samePoint(beforeElement.position, afterElement.position)) {
      events.push({
        ...base,
        id: createEventId(),
        type: 'element.moved',
        detail: {
          elementId: afterElement.id,
          previousPosition: { ...beforeElement.position },
          nextPosition: { ...afterElement.position },
        },
      });
    }
  }

  for (const [beforeElement, afterElement] of keptElementPairs) {
    const changes = elementChanges(beforeElement, afterElement);
    if (changes.length === 0) continue;
    events.push({
      ...base,
      id: createEventId(),
      type: 'element.propertiesChanged',
      detail: { elementId: afterElement.id, hostRef: afterElement.hostRef, changes },
    });
  }

  for (const [beforeConnection, afterConnection] of [...keptConnectionPairs, ...connectionPairs]) {
    const changes = connectionChanges(beforeConnection, afterConnection);
    if (changes.length === 0) continue;
    events.push({
      ...base,
      id: createEventId(),
      type: 'connection.propertiesChanged',
      detail: { connectionId: afterConnection.id, changes },
    });
  }

  if (before.process && after.process) {
    const changes = processChanges(before.process, after.process);
    if (changes.length > 0) {
      events.push({
        ...base,
        id: createEventId(),
        type: 'process.propertiesChanged',
        detail: { changes },
      });
    }
  }

  for (const element of addedElements) {
    if (pairedAddedElementIds.has(element.id)) continue;
    events.push({
      ...base,
      id: createEventId(),
      type: 'element.added',
      detail: { element: cloneElement(element) },
    });
  }

  for (const connection of [...addedConnections, ...rewiredAfter]) {
    if (pairedAddedConnectionIds.has(connection.id)) continue;
    events.push({
      ...base,
      id: createEventId(),
      type: 'connection.added',
      detail: {
        connection: cloneConnection(connection),
        source: endpoint(connection.source, false),
        target: endpoint(connection.target, false),
      },
    });
  }

  return events;
}
