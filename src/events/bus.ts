import type { CanvasEvent, CanvasEventHandler, CanvasEventType } from './types';

export type SubscribeType = CanvasEventType | '*';

export interface EventBus {
  subscribe(type: SubscribeType, handler: CanvasEventHandler): () => void;
  publish(event: CanvasEvent): void;
}

/**
 * Creates an in-browser pub/sub bus. Handlers that throw are skipped so the
 * remaining handlers for the same event still run.
 */
export function createEventBus(): EventBus {
  const typed = new Map<CanvasEventType, Set<CanvasEventHandler>>();
  const wildcards = new Set<CanvasEventHandler>();

  const subscribe = (type: SubscribeType, handler: CanvasEventHandler): (() => void) => {
    if (type === '*') {
      wildcards.add(handler);
      return () => {
        wildcards.delete(handler);
      };
    }

    let set = typed.get(type);
    if (!set) {
      set = new Set();
      typed.set(type, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
      if (set && set.size === 0) typed.delete(type);
    };
  };

  const publish = (event: CanvasEvent): void => {
    const handlers: CanvasEventHandler[] = [];
    const typedSet = typed.get(event.type);
    if (typedSet) handlers.push(...typedSet);
    handlers.push(...wildcards);

    for (const handler of handlers) {
      try {
        handler(event);
      } catch (err) {
        // A throwing handler must not stop the remaining handlers (R3.4).
        console.error('[canvas-events] handler failed', err);
      }
    }
  };

  return { subscribe, publish };
}
