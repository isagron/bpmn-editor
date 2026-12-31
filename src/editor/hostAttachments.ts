import type { CanvasEvent } from '@/events';

/** Data the host attaches to elements by id. */
export interface HostAttachments<T> {
  active: ReadonlyMap<string, T>;
  /** Data of removed elements, restored when undo or redo brings the element back. */
  removed: ReadonlyMap<string, T>;
}

/** Keeps attachments on their elements through id changes and removals. */
export function followAttachments<T>(state: HostAttachments<T>, events: readonly CanvasEvent[]): HostAttachments<T> {
  if (state.active.size === 0 && state.removed.size === 0) return state;
  const active = new Map(state.active);
  const removed = new Map(state.removed);
  let changed = false;
  for (const event of events) {
    if (event.type === 'element.idChanged') {
      const entry = active.get(event.detail.oldId);
      if (!entry) continue;
      active.delete(event.detail.oldId);
      active.set(event.detail.newId, entry);
      changed = true;
    } else if (event.type === 'element.removed') {
      const id = event.detail.element.id;
      const entry = active.get(id);
      if (!entry) continue;
      active.delete(id);
      removed.set(id, entry);
      changed = true;
    } else if (event.type === 'element.added') {
      const id = event.detail.element.id;
      const entry = removed.get(id);
      if (!entry) continue;
      removed.delete(id);
      // A new element can reuse an old id, so only history restores data.
      if (event.cause === 'undo' || event.cause === 'redo') active.set(id, entry);
      changed = true;
    }
  }
  return changed ? { active, removed } : state;
}
