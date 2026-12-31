import type { BpmnNodeType } from '@/model';
import { toSoftCssColor } from '@/palette';
import type { BpmnNodeData } from '../types';

/** Type defaults used when a node was not created from a palette element (e.g. BPMN import). */
const DEFAULT_ACCENT: Record<BpmnNodeType, string> = {
  startEvent: 'var(--node-start)',
  endEvent: 'var(--node-end)',
  serviceTask: 'var(--node-service)',
  externalTask: 'var(--node-service)',
  userTask: 'var(--node-user)',
  exclusiveGateway: 'var(--node-decision)',
  parallelGateway: 'var(--node-parallel)',
  inclusiveGateway: 'var(--node-router)',
  eventBasedGateway: 'var(--node-catch)',
  timerEvent: 'var(--node-catch)',
  scheduleEvent: 'var(--node-catch)',
  messageEvent: 'var(--node-catch)',
  callActivity: 'var(--node-service)',
  subProcess: 'var(--node-service)',
};

/** CSS color for a node's accent (left border / icon), preferring the palette color it was added with. */
export function nodeAccentColor(data: BpmnNodeData, type?: string | null): string {
  if (data.accentColor) return data.accentColor;
  if (type && type in DEFAULT_ACCENT) return DEFAULT_ACCENT[type as BpmnNodeType];
  return 'var(--accent)';
}

/** Soft tint of the node accent, for icon badge backgrounds. */
export function nodeAccentSoft(data: BpmnNodeData, type?: string | null): string {
  return toSoftCssColor(nodeAccentColor(data, type));
}
