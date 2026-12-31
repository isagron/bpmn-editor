export type BpmnNodeType =
  | 'startEvent'
  | 'endEvent'
  | 'serviceTask'
  | 'externalTask'
  | 'exclusiveGateway'
  | 'parallelGateway'
  | 'inclusiveGateway'
  | 'eventBasedGateway'
  | 'userTask'
  | 'timerEvent'
  | 'scheduleEvent'
  | 'messageEvent'
  | 'callActivity'
  | 'subProcess';

export type ElementCategory = 'events' | 'tasks' | 'gateways' | 'containers';

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export type BpmnNodeProperties = Record<string, unknown>;

export interface BpmnNode {
  id: string;
  type: BpmnNodeType;
  name: string;
  position: Point;
  size: Size;
  properties: BpmnNodeProperties;
  /**
   * ID of the inline sub-process (frame) that contains this node (Story 11).
   * Positions of contained nodes are absolute diagram coordinates (OQ-8).
   */
  parentId?: string;
  /** Host identifier of the palette element this node was created from. Written as `bpe:hostRef`. */
  hostRef?: string;
}

export interface BpmnEdge {
  id: string;
  source: string;
  target: string;
  name: string;
  conditionExpression?: string;
  isDefault?: boolean;
  waypoints?: Point[];
}

export interface ProcessMeta {
  id: string;
  name: string;
  isExecutable: boolean;
  targetNamespace?: string;
}

export interface BpmnDiagram {
  process: ProcessMeta;
  nodes: BpmnNode[];
  edges: BpmnEdge[];
}
