import type { Edge, Node } from '@xyflow/react';
import type { ShownFields } from './elementFields';
import type { BpmnNodeProperties, GatewayMode, BpmnNodeType, Point, ProcessMeta, Size, ValidationViolation } from '@/model';

export interface BpmnNodeData extends Record<string, unknown> {
  name: string;
  size: Size;
  properties: BpmnNodeProperties;
  /**
   * CSS color from the palette element this node was created from (token `var(--…)` or hex).
   * Drives the left accent / icon color on the canvas. Not part of BPMN XML.
   */
  accentColor?: string;
  /** Host identifier of the palette element this node was created from. */
  hostRef?: string;
  /** Validation errors of this node, added for rendering only. */
  errors?: ValidationViolation[];
  /** Input and output fields, added for rendering only. */
  fields?: ShownFields;
  /** Effective gateway mode, added for rendering only. */
  gatewayMode?: GatewayMode | null;
}

export interface BpmnEdgeData extends Record<string, unknown> {
  name: string;
  conditionExpression?: string;
  isDefault?: boolean;
  waypoints?: Point[];
  /** Added for rendering only: whether the canvas offers to make this the default flow. */
  canBeDefault?: boolean;
  /** Added for rendering only: whether the source gateway is selected. */
  sourceSelected?: boolean;
}

export type FlowBpmnNode = Node<BpmnNodeData, BpmnNodeType>;
export type FlowBpmnEdge = Edge<BpmnEdgeData>;

/** The editor's whole diagram state, as kept in undo history. */
export interface EditorSnapshot {
  process: ProcessMeta;
  nodes: FlowBpmnNode[];
  edges: FlowBpmnEdge[];
}
