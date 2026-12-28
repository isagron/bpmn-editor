import BpmnModdle from 'bpmn-moddle';

export function createBpmnModdle(): BpmnModdle {
  return new BpmnModdle();
}

export const bpmnModdle = createBpmnModdle();
