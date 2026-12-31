import { getConverterByNodeType } from '@/bpmn';
import { NODE_TYPE_LIST, type BpmnNodeType, type ElementCategory } from '@/model';

export interface ElementTypeOption {
  type: BpmnNodeType;
  label: string;
  /** BPMN 2.0 element name shown to the user, for example `bpmn:UserTask`. */
  bpmnTag: string;
  description: string;
  category: ElementCategory;
}

const DESCRIPTIONS: Record<BpmnNodeType, string> = {
  startEvent: 'Entry point that starts the process',
  endEvent: 'Marks the end of a process branch',
  serviceTask: 'Automated system, script, or API step',
  externalTask: 'Step that an outside worker picks up and completes',
  userTask: 'Step where a person provides input',
  exclusiveGateway: 'Routes to exactly one branch',
  parallelGateway: 'Splits or joins concurrent branches',
  inclusiveGateway: 'Routes to one or more branches, with a default',
  eventBasedGateway: 'Takes the branch of the first event that occurs',
  timerEvent: 'Waits for a duration, then continues',
  scheduleEvent: 'Waits until a chosen date and time',
  messageEvent: 'Waits until a named message arrives',
  callActivity: 'Calls another process and waits for it to finish',
  subProcess: 'Frame that groups steps, with its own start and end',
};

/** Every element type, in registry order. Used by the Add element dialog (OQ-4). */
export const ELEMENT_TYPE_OPTIONS: ElementTypeOption[] = NODE_TYPE_LIST.map((descriptor) => ({
  type: descriptor.type,
  label: descriptor.label,
  bpmnTag: getConverterByNodeType(descriptor.type)?.bpmnType ?? `bpmn:${descriptor.type}`,
  description: DESCRIPTIONS[descriptor.type],
  category: descriptor.category,
}));

/** Element types in the task category. Used by the Properties panel type selector. */
export const TASK_TYPE_OPTIONS: ElementTypeOption[] = ELEMENT_TYPE_OPTIONS.filter(
  (option) => option.category === 'tasks',
);
