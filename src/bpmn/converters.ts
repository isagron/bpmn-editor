import type BpmnModdle from 'bpmn-moddle';
import type { BpmnNode, BpmnNodeProperties, BpmnNodeType } from '../model';
import { BPE_PREFIX, readTaskType, writeTaskType } from './extensions';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ModdleElement = Record<string, any>;

/** Which event definition distinguishes events that share one BPMN element type. */
export const EVENT_DEFINITION_KINDS = ['timer', 'schedule', 'message'] as const;
export type EventDefinitionKind = (typeof EVENT_DEFINITION_KINDS)[number];

/** Which task kind distinguishes tasks that share `bpmn:ServiceTask`. */
export const TASK_DEFINITION_KINDS = ['external'] as const;
export type TaskDefinitionKind = (typeof TASK_DEFINITION_KINDS)[number];

/** Collects root-level elements that several nodes refer to, such as `bpmn:Message` (R9.2). */
export interface ExportContext {
  /** Prefix of the extension namespace. */
  extensionPrefix: string;
  /** Returns the `bpmn:Message` for a name, creating it on first use. Same name, same element. */
  messageFor(name: string): ModdleElement;
  /** Every message created so far, in creation order. */
  messages(): ModdleElement[];
}

export interface NodeConverter {
  nodeType: BpmnNodeType;
  bpmnType: string;
  /** Set for events that share `bpmnType` with others, such as the three intermediate catch events. */
  eventDefinition?: EventDefinitionKind;
  /** Set for tasks that share `bpmnType` with a plain task. Written as `bpe:taskType`. */
  taskDefinition?: TaskDefinitionKind;
  fromModdle: (element: ModdleElement) => BpmnNodeProperties;
  toModdle: (moddle: BpmnModdle, node: BpmnNode, ctx: ExportContext) => ModdleElement;
}

const simpleConverter = (nodeType: BpmnNodeType, bpmnType: string): NodeConverter => ({
  nodeType,
  bpmnType,
  fromModdle: () => ({}),
  toModdle: (moddle, node) =>
    moddle.create(bpmnType, {
      id: node.id,
      name: node.name || undefined,
    }),
});

/** External task: BPMN has none, so it is a service task marked in the editor namespace. */
const externalTaskConverter: NodeConverter = {
  nodeType: 'externalTask',
  bpmnType: 'bpmn:ServiceTask',
  taskDefinition: 'external',
  fromModdle: () => ({}),
  toModdle: (moddle, node, ctx) => {
    const element = moddle.create('bpmn:ServiceTask', { id: node.id, name: node.name || undefined });
    writeTaskType(element, 'external', ctx.extensionPrefix);
    return element;
  },
};

/** Inclusive and parallel gateways keep their mode in `gatewayDirection`. */
const gatewayConverter = (nodeType: BpmnNodeType, bpmnType: string): NodeConverter => ({
  nodeType,
  bpmnType,
  fromModdle: (element) => {
    if (element.gatewayDirection === 'Diverging') return { gatewayMode: 'fork' };
    if (element.gatewayDirection === 'Converging') return { gatewayMode: 'join' };
    return {};
  },
  toModdle: (moddle, node) => {
    const mode = node.properties.gatewayMode;
    return moddle.create(bpmnType, {
      id: node.id,
      name: node.name || undefined,
      ...(mode === 'fork' ? { gatewayDirection: 'Diverging' } : {}),
      ...(mode === 'join' ? { gatewayDirection: 'Converging' } : {}),
    });
  },
});

/** Returns a formal expression with the given body, or undefined when the body is empty. */
function formalExpression(moddle: BpmnModdle, body: unknown): ModdleElement | undefined {
  if (typeof body !== 'string' || body.trim().length === 0) return undefined;
  return moddle.create('bpmn:FormalExpression', { body: body.trim() });
}

function findEventDefinition(element: ModdleElement, type: string): ModdleElement | undefined {
  return (element.eventDefinitions ?? []).find((def: ModdleElement) => def.$type === type);
}

function stringProperty(node: BpmnNode, key: string): string {
  const value = node.properties[key];
  return typeof value === 'string' ? value : '';
}

/** Timer: a countdown, `timeDuration` in ISO 8601 (R7.1). */
const timerEventConverter: NodeConverter = {
  nodeType: 'timerEvent',
  bpmnType: 'bpmn:IntermediateCatchEvent',
  eventDefinition: 'timer',
  fromModdle: (element) => {
    const definition = findEventDefinition(element, 'bpmn:TimerEventDefinition');
    const body = definition?.timeDuration?.body;
    return typeof body === 'string' ? { duration: body } : {};
  },
  toModdle: (moddle, node) => {
    const duration = formalExpression(moddle, stringProperty(node, 'duration'));
    const definition = moddle.create('bpmn:TimerEventDefinition', {
      ...(duration ? { timeDuration: duration } : {}),
    });
    return moddle.create('bpmn:IntermediateCatchEvent', {
      id: node.id,
      name: node.name || undefined,
      eventDefinitions: [definition],
    });
  },
};

/** Schedule: waits until a date-time, `timeDate` in ISO 8601 with time zone (R8.1). */
const scheduleEventConverter: NodeConverter = {
  nodeType: 'scheduleEvent',
  bpmnType: 'bpmn:IntermediateCatchEvent',
  eventDefinition: 'schedule',
  fromModdle: (element) => {
    const definition = findEventDefinition(element, 'bpmn:TimerEventDefinition');
    const body = definition?.timeDate?.body;
    return typeof body === 'string' ? { dateTime: body } : {};
  },
  toModdle: (moddle, node) => {
    const dateTime = formalExpression(moddle, stringProperty(node, 'dateTime'));
    const definition = moddle.create('bpmn:TimerEventDefinition', {
      ...(dateTime ? { timeDate: dateTime } : {}),
    });
    return moddle.create('bpmn:IntermediateCatchEvent', {
      id: node.id,
      name: node.name || undefined,
      eventDefinitions: [definition],
    });
  },
};

/** Message: waits for a named `bpmn:message`, which is written at the definitions root (R9.1, R9.2). */
const messageEventConverter: NodeConverter = {
  nodeType: 'messageEvent',
  bpmnType: 'bpmn:IntermediateCatchEvent',
  eventDefinition: 'message',
  fromModdle: (element) => {
    const definition = findEventDefinition(element, 'bpmn:MessageEventDefinition');
    const name = definition?.messageRef?.name;
    return typeof name === 'string' ? { messageName: name } : {};
  },
  toModdle: (moddle, node, ctx) => {
    const name = stringProperty(node, 'messageName').trim();
    const definitionAttrs = name ? { messageRef: ctx.messageFor(name) } : {};
    const definition = moddle.create('bpmn:MessageEventDefinition', definitionAttrs);
    return moddle.create('bpmn:IntermediateCatchEvent', {
      id: node.id,
      name: node.name || undefined,
      eventDefinitions: [definition],
    });
  },
};

/** Nested Workflow: calls a separate process by ID (R10.1, AC10.1, AC10.2). */
const callActivityConverter: NodeConverter = {
  nodeType: 'callActivity',
  bpmnType: 'bpmn:CallActivity',
  fromModdle: (element) =>
    typeof element.calledElement === 'string' ? { calledElement: element.calledElement } : {},
  toModdle: (moddle, node) => {
    const calledElement = stringProperty(node, 'calledElement').trim();
    return moddle.create('bpmn:CallActivity', {
      id: node.id,
      name: node.name || undefined,
      ...(calledElement ? { calledElement } : {}),
    });
  },
};

/**
 * Inline sub-process (Story 11): an embedded `bpmn:subProcess`, not triggered by an event.
 * Its children are written by the exporter inside `flowElements`, not here.
 */
const subProcessConverter: NodeConverter = {
  nodeType: 'subProcess',
  bpmnType: 'bpmn:SubProcess',
  fromModdle: () => ({}),
  toModdle: (moddle, node) =>
    moddle.create('bpmn:SubProcess', {
      id: node.id,
      name: node.name || undefined,
      triggeredByEvent: false,
    }),
};

export const NODE_CONVERTERS: NodeConverter[] = [
  simpleConverter('startEvent', 'bpmn:StartEvent'),
  simpleConverter('endEvent', 'bpmn:EndEvent'),
  simpleConverter('serviceTask', 'bpmn:ServiceTask'),
  externalTaskConverter,
  simpleConverter('exclusiveGateway', 'bpmn:ExclusiveGateway'),
  gatewayConverter('parallelGateway', 'bpmn:ParallelGateway'),
  gatewayConverter('inclusiveGateway', 'bpmn:InclusiveGateway'),
  simpleConverter('eventBasedGateway', 'bpmn:EventBasedGateway'),
  simpleConverter('userTask', 'bpmn:UserTask'),
  timerEventConverter,
  scheduleEventConverter,
  messageEventConverter,
  callActivityConverter,
  subProcessConverter,
];

const byNodeType = new Map<BpmnNodeType, NodeConverter>(
  NODE_CONVERTERS.map((converter) => [converter.nodeType, converter]),
);

export function getConverterByNodeType(nodeType: BpmnNodeType): NodeConverter | undefined {
  return byNodeType.get(nodeType);
}

/**
 * Finds the converter for a BPMN element type. Events that share a type are told apart by
 * `eventDefinition`. Without one, only converters that have no event definition match.
 */
export function getConverterByBpmnType(
  bpmnType: string,
  eventDefinition?: EventDefinitionKind,
  taskDefinition?: TaskDefinitionKind,
): NodeConverter | undefined {
  return NODE_CONVERTERS.find(
    (converter) =>
      converter.bpmnType === bpmnType &&
      converter.eventDefinition === eventDefinition &&
      converter.taskDefinition === taskDefinition,
  );
}

/** Finds the converter for an element read from an XML document (imports only). */
export function getConverterForModdleElement(
  element: ModdleElement,
  editorPrefixes: readonly string[] = [],
): NodeConverter | undefined {
  if (element.$type === 'bpmn:ServiceTask' && readTaskType(element, editorPrefixes) === 'external') {
    return externalTaskConverter;
  }
  if (element.$type !== 'bpmn:IntermediateCatchEvent') {
    return getConverterByBpmnType(element.$type);
  }

  const timer = findEventDefinition(element, 'bpmn:TimerEventDefinition');
  if (timer) {
    return byNodeType.get(timer.timeDate ? 'scheduleEvent' : 'timerEvent');
  }
  if (findEventDefinition(element, 'bpmn:MessageEventDefinition')) {
    return byNodeType.get('messageEvent');
  }
  return undefined;
}

/**
 * Creates the export context for one export run. Message ids are `Message_<name>`,
 * with a numeric suffix if two different names would produce the same id.
 */
export function createExportContext(moddle: BpmnModdle, extensionPrefix = BPE_PREFIX): ExportContext {
  const byName = new Map<string, ModdleElement>();
  const usedIds = new Set<string>();
  const list: ModdleElement[] = [];

  return {
    extensionPrefix,
    messageFor(name) {
      const existing = byName.get(name);
      if (existing) return existing;

      const base = `Message_${name.replace(/[^A-Za-z0-9_]/g, '_')}`;
      let id = base;
      for (let index = 2; usedIds.has(id); index += 1) {
        id = `${base}_${index}`;
      }
      usedIds.add(id);

      const message = moddle.create('bpmn:Message', { id, name });
      byName.set(name, message);
      list.push(message);
      return message;
    },
    messages: () => [...list],
  };
}
