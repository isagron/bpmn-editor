import type { BpmnNodeProperties, BpmnNodeType, Point, ProcessMeta, Size } from '@/model';

export const CANVAS_EVENT_TYPES = [
  'element.added',
  'element.removed',
  'connection.added',
  'connection.removed',
  'element.moved',
  'element.parentChanged',
  'diagram.replaced',
  'element.idChanged',
  'connection.idChanged',
  'element.propertiesChanged',
  'connection.propertiesChanged',
  'process.propertiesChanged',
  'selection.changed',
  'history.undo',
  'history.redo',
  'history.changed',
] as const;

export type CanvasEventType = (typeof CANVAS_EVENT_TYPES)[number];

/** `host` marks a change made by a host command on the editor handle. */
export type CanvasEventCause = 'edit' | 'undo' | 'redo' | 'new' | 'import' | 'host';

export interface ElementSnapshot {
  id: string;
  type: BpmnNodeType;
  /** BPMN element name, for example `bpmn:ServiceTask`. */
  bpmnType: string;
  /** Host identifier from the palette entry, or null for plain BPMN elements. */
  hostRef: string | null;
  name: string;
  /** Position stored on the element: relative to its parent when it has one. */
  position: Point;
  size: Size;
  properties: BpmnNodeProperties;
  parentId?: string;
}

export interface ConnectionSnapshot {
  id: string;
  name: string;
  source: string;
  target: string;
  conditionExpression?: string;
  isDefault?: boolean;
}

export interface StructuralSnapshot {
  elements: ElementSnapshot[];
  connections: ConnectionSnapshot[];
  /** When present on both sides of a diff, process field changes are published too. */
  process?: ProcessMeta;
}

export interface ElementAddedDetail {
  element: ElementSnapshot;
}

export interface ElementRemovedDetail {
  element: ElementSnapshot;
}

export interface ConnectionAddedDetail {
  connection: ConnectionSnapshot;
}

export interface ConnectionRemovedDetail {
  connection: ConnectionSnapshot;
}

export interface ElementMovedDetail {
  elementId: string;
  previousPosition: Point;
  nextPosition: Point;
}

export interface ElementParentChangedDetail {
  elementId: string;
  previousParentId?: string;
  nextParentId?: string;
}

export interface DiagramReplacedDetail {
  process: ProcessMeta;
  elements: ElementSnapshot[];
  connections: ConnectionSnapshot[];
}

export interface ElementIdChangedDetail {
  oldId: string;
  newId: string;
  hostRef: string | null;
}

export interface ConnectionIdChangedDetail {
  oldId: string;
  newId: string;
}

/** One changed field. `key` is `name`, `type`, a connection or process field, or a property name. */
export interface PropertyChange {
  key: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface ElementPropertiesChangedDetail {
  elementId: string;
  hostRef: string | null;
  changes: PropertyChange[];
}

export interface ConnectionPropertiesChangedDetail {
  connectionId: string;
  changes: PropertyChange[];
}

export interface ProcessPropertiesChangedDetail {
  changes: PropertyChange[];
}

export interface SelectionIds {
  elementIds: string[];
  connectionIds: string[];
}

export interface SelectionChangedDetail extends SelectionIds {
  previous: SelectionIds;
}

/** A host change being undone or redone. `state` is the value the host sets. */
export interface HostHistoryEntryState {
  elementId?: string;
  label: string;
  state: unknown;
}

export interface HistoryEntriesDetail {
  entries: HostHistoryEntryState[];
}

export interface HistoryChangedDetail {
  canUndo: boolean;
  canRedo: boolean;
}

export type CanvasEventDetail =
  | ElementAddedDetail
  | ElementRemovedDetail
  | ConnectionAddedDetail
  | ConnectionRemovedDetail
  | ElementMovedDetail
  | ElementParentChangedDetail
  | DiagramReplacedDetail
  | ElementIdChangedDetail
  | ConnectionIdChangedDetail
  | ElementPropertiesChangedDetail
  | ConnectionPropertiesChangedDetail
  | ProcessPropertiesChangedDetail
  | SelectionChangedDetail
  | HistoryEntriesDetail
  | HistoryChangedDetail;

export interface CanvasEventBase {
  id: string;
  timestamp: string;
  cause: CanvasEventCause;
  transactionId: string;
}

export type CanvasEvent =
  | (CanvasEventBase & { type: 'element.added'; detail: ElementAddedDetail })
  | (CanvasEventBase & { type: 'element.removed'; detail: ElementRemovedDetail })
  | (CanvasEventBase & { type: 'connection.added'; detail: ConnectionAddedDetail })
  | (CanvasEventBase & { type: 'connection.removed'; detail: ConnectionRemovedDetail })
  | (CanvasEventBase & { type: 'element.moved'; detail: ElementMovedDetail })
  | (CanvasEventBase & { type: 'element.parentChanged'; detail: ElementParentChangedDetail })
  | (CanvasEventBase & { type: 'diagram.replaced'; detail: DiagramReplacedDetail })
  | (CanvasEventBase & { type: 'element.idChanged'; detail: ElementIdChangedDetail })
  | (CanvasEventBase & { type: 'connection.idChanged'; detail: ConnectionIdChangedDetail })
  | (CanvasEventBase & { type: 'element.propertiesChanged'; detail: ElementPropertiesChangedDetail })
  | (CanvasEventBase & { type: 'connection.propertiesChanged'; detail: ConnectionPropertiesChangedDetail })
  | (CanvasEventBase & { type: 'process.propertiesChanged'; detail: ProcessPropertiesChangedDetail })
  | (CanvasEventBase & { type: 'selection.changed'; detail: SelectionChangedDetail })
  | (CanvasEventBase & { type: 'history.undo'; detail: HistoryEntriesDetail })
  | (CanvasEventBase & { type: 'history.redo'; detail: HistoryEntriesDetail })
  | (CanvasEventBase & { type: 'history.changed'; detail: HistoryChangedDetail });

export type CanvasEventHandler = (event: CanvasEvent) => void;
