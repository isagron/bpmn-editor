import { describeIsoDuration, type BpmnNodeType } from '@/model';

export type CatchEventType = Extract<BpmnNodeType, 'timerEvent' | 'scheduleEvent' | 'messageEvent'>;

export const CATCH_EVENT_TYPES: readonly CatchEventType[] = ['timerEvent', 'scheduleEvent', 'messageEvent'];

export function isCatchEventType(type: string | undefined): type is CatchEventType {
  return CATCH_EVENT_TYPES.includes(type as CatchEventType);
}

/** Short text shown under the element name on the canvas. */
export function catchEventSummary(type: CatchEventType, properties: Record<string, unknown>): string {
  if (type === 'timerEvent') {
    const duration = typeof properties.duration === 'string' ? properties.duration : '';
    return describeIsoDuration(duration) ?? 'Set a duration';
  }

  if (type === 'scheduleEvent') {
    const dateTime = typeof properties.dateTime === 'string' ? properties.dateTime : '';
    const date = dateTime ? new Date(dateTime) : null;
    if (!date || Number.isNaN(date.getTime())) return 'Set a date';
    return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  const messageName = typeof properties.messageName === 'string' ? properties.messageName.trim() : '';
  return messageName || 'Set a message name';
}
