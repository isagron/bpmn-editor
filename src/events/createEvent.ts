import { createEventId } from './ids';
import type { CanvasEvent, CanvasEventCause, CanvasEventType } from './types';

/** Builds one event envelope for events that do not come from a snapshot diff. */
export function createEvent<T extends CanvasEventType>(
  type: T,
  detail: Extract<CanvasEvent, { type: T }>['detail'],
  cause: CanvasEventCause,
  transactionId: string,
): CanvasEvent {
  return {
    id: createEventId(),
    type,
    timestamp: new Date().toISOString(),
    cause,
    transactionId,
    detail,
  } as CanvasEvent;
}
