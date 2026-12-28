import type { Edge, Node } from '@xyflow/react';
import type { BpmnNodeProperties, BpmnNodeType, Point, ProcessMeta, Size } from '@/model';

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
  error?: string;
}

export interface BpmnEdgeData extends Record<string, unknown> {
  name: string;
  conditionExpression?: string;
  isDefault?: boolean;
  waypoints?: Point[];
  onInsertNode?: (edgeId: string, nodeType: BpmnNodeType, name?: string) => void;
}

export type FlowBpmnNode = Node<BpmnNodeData, BpmnNodeType>;
export type FlowBpmnEdge = Edge<BpmnEdgeData>;

/** The editor's whole diagram state, as kept in undo history. */
export interface EditorSnapshot {
  process: ProcessMeta;
  nodes: FlowBpmnNode[];
  edges: FlowBpmnEdge[];
}
