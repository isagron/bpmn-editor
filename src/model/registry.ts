import type { BpmnDiagram, BpmnNode, BpmnNodeProperties, BpmnNodeType, ElementCategory, Point, Size } from './types';

export interface NodeTypeDescriptor {
  type: BpmnNodeType;
  label: string;
  category: ElementCategory;
  defaultSize: Size;
  idPrefix: string;
  allowIncoming: boolean;
  allowOutgoing: boolean;
  createDefaultProperties: () => BpmnNodeProperties;
}

export const NODE_TYPE_REGISTRY: Record<BpmnNodeType, NodeTypeDescriptor> = {
  startEvent: {
    type: 'startEvent',
    label: 'Start Event',
    category: 'events',
    defaultSize: { width: 36, height: 36 },
    idPrefix: 'StartEvent_',
    allowIncoming: false,
    allowOutgoing: true,
    createDefaultProperties: () => ({}),
  },
  endEvent: {
    type: 'endEvent',
    label: 'End Event',
    category: 'events',
    defaultSize: { width: 36, height: 36 },
    idPrefix: 'EndEvent_',
    allowIncoming: true,
    allowOutgoing: false,
    createDefaultProperties: () => ({}),
  },
  serviceTask: {
    type: 'serviceTask',
    label: 'Service Task',
    category: 'tasks',
    defaultSize: { width: 120, height: 80 },
    idPrefix: 'ServiceTask_',
    allowIncoming: true,
    allowOutgoing: true,
    createDefaultProperties: () => ({}),
  },
  externalTask: {
    type: 'externalTask',
    label: 'External Task',
    category: 'tasks',
    defaultSize: { width: 240, height: 64 },
    idPrefix: 'ExternalTask_',
    allowIncoming: true,
    allowOutgoing: true,
    createDefaultProperties: () => ({}),
  },
  exclusiveGateway: {
    type: 'exclusiveGateway',
    label: 'Exclusive Gateway',
    category: 'gateways',
    defaultSize: { width: 50, height: 50 },
    idPrefix: 'ExclusiveGateway_',
    allowIncoming: true,
    allowOutgoing: true,
    createDefaultProperties: () => ({}),
  },
  parallelGateway: {
    type: 'parallelGateway',
    label: 'Parallel Gateway',
    category: 'gateways',
    defaultSize: { width: 50, height: 50 },
    idPrefix: 'ParallelGateway_',
    allowIncoming: true,
    allowOutgoing: true,
    createDefaultProperties: () => ({}),
  },
  inclusiveGateway: {
    type: 'inclusiveGateway',
    label: 'Multi Router',
    category: 'gateways',
    defaultSize: { width: 50, height: 50 },
    idPrefix: 'InclusiveGateway_',
    allowIncoming: true,
    allowOutgoing: true,
    createDefaultProperties: () => ({}),
  },
  eventBasedGateway: {
    type: 'eventBasedGateway',
    label: 'Event-Based Gateway',
    category: 'gateways',
    defaultSize: { width: 50, height: 50 },
    idPrefix: 'EventBasedGateway_',
    allowIncoming: true,
    allowOutgoing: true,
    createDefaultProperties: () => ({}),
  },
  userTask: {
    type: 'userTask',
    label: 'User Task',
    category: 'tasks',
    defaultSize: { width: 240, height: 64 },
    idPrefix: 'UserTask_',
    allowIncoming: true,
    allowOutgoing: true,
    createDefaultProperties: () => ({}),
  },
  timerEvent: {
    type: 'timerEvent',
    label: 'Timer',
    category: 'events',
    defaultSize: { width: 36, height: 36 },
    idPrefix: 'TimerEvent_',
    allowIncoming: true,
    allowOutgoing: true,
    // ISO 8601 duration (R7.1). Five minutes matches the example in the spec.
    createDefaultProperties: () => ({ duration: 'PT5M' }),
  },
  scheduleEvent: {
    type: 'scheduleEvent',
    label: 'Schedule',
    category: 'events',
    defaultSize: { width: 36, height: 36 },
    idPrefix: 'ScheduleEvent_',
    allowIncoming: true,
    allowOutgoing: true,
    // ISO 8601 date-time with time zone (R8.2). Empty until the user picks a date.
    createDefaultProperties: () => ({ dateTime: '' }),
  },
  messageEvent: {
    type: 'messageEvent',
    label: 'Message',
    category: 'events',
    defaultSize: { width: 36, height: 36 },
    idPrefix: 'MessageEvent_',
    allowIncoming: true,
    allowOutgoing: true,
    // Required name of the bpmn:message that the event waits for (R9.2, R9.3).
    createDefaultProperties: () => ({ messageName: '' }),
  },
  callActivity: {
    type: 'callActivity',
    label: 'Nested Workflow',
    category: 'tasks',
    defaultSize: { width: 200, height: 72 },
    idPrefix: 'CallActivity_',
    allowIncoming: true,
    allowOutgoing: true,
    // ID of the separate process to call (R10.2). Empty until the user fills it in.
    createDefaultProperties: () => ({ calledElement: '' }),
  },
  subProcess: {
    type: 'subProcess',
    label: 'Inline Sub-Process',
    category: 'containers',
    // Default frame size. It holds a start and an end event (AC11.4).
    defaultSize: { width: 480, height: 240 },
    idPrefix: 'SubProcess_',
    allowIncoming: true,
    allowOutgoing: true,
    createDefaultProperties: () => ({}),
  },
};

export const NODE_TYPE_LIST: NodeTypeDescriptor[] = Object.values(NODE_TYPE_REGISTRY);

export function getNodeDescriptor(type: BpmnNodeType): NodeTypeDescriptor {
  return NODE_TYPE_REGISTRY[type];
}

/**
 * Approximate size of a node as drawn on the canvas. The BPMN default sizes are often
 * much smaller than the cards, pills, and gateway shapes.
 */
export function renderedSize(type: BpmnNodeType | undefined): Size {
  switch (type) {
    case 'startEvent':
    case 'endEvent':
      return { width: 120, height: 40 };
    case 'timerEvent':
    case 'scheduleEvent':
    case 'messageEvent':
      return { width: 160, height: 42 };
    case 'exclusiveGateway':
    case 'parallelGateway':
    case 'inclusiveGateway':
    case 'eventBasedGateway':
      return { width: 180, height: 56 };
    case 'subProcess':
      return { ...getNodeDescriptor(type).defaultSize };
    default:
      return { width: 240, height: 62 };
  }
}

export function generateElementId(prefix: string, existingIds: Set<string>): string {
  let index = 1;
  while (existingIds.has(`${prefix}${index}`)) {
    index += 1;
  }
  return `${prefix}${index}`;
}

export function collectExistingIds(diagram: BpmnDiagram): Set<string> {
  const ids = new Set<string>();
  ids.add(diagram.process.id);
  for (const node of diagram.nodes) {
    ids.add(node.id);
  }
  for (const edge of diagram.edges) {
    ids.add(edge.id);
  }
  return ids;
}

export function createNode(
  type: BpmnNodeType,
  position: Point,
  existingIds: Set<string>,
  overrides?: Partial<BpmnNode>,
): BpmnNode {
  const descriptor = getNodeDescriptor(type);
  const id = overrides?.id ?? generateElementId(descriptor.idPrefix, existingIds);
  const node: BpmnNode = {
    id,
    type,
    name: overrides?.name ?? '',
    position: { x: Math.round(position.x), y: Math.round(position.y) },
    size: overrides?.size ?? { ...descriptor.defaultSize },
    properties: overrides?.properties ?? descriptor.createDefaultProperties(),
  };
  if (overrides?.parentId) {
    node.parentId = overrides.parentId;
  }
  return node;
}

export function createEmptyDiagram(): BpmnDiagram {
  return {
    process: {
      id: 'Process_1',
      name: 'New Process',
      isExecutable: true,
      targetNamespace: 'http://bpmn.io/schema/bpmn',
    },
    nodes: [
      {
        id: 'StartEvent_1',
        type: 'startEvent',
        name: 'Start',
        position: { x: 160, y: 200 },
        size: { width: 36, height: 36 },
        properties: {},
      },
    ],
    edges: [],
  };
}
