import { useEffect, useRef, useState, type RefObject } from 'react';

/** The editor the user interacted with last. Used when nothing on the page has focus. */
let activeEditor: HTMLElement | null = null;

export const EDITOR_ROOT_CLASS = 'bpmn-editor';

/**
 * Whether a keyboard event belongs to the editor rooted at `root`.
 * Events from inside the root do. When focus has fallen back to the page body, for example
 * after a focused element was removed, they do only if this editor was used last.
 */
export function isEventForEditor(event: Event, root: HTMLElement | null): boolean {
  const target = event.target as Node | null;
  if (!root || !target) return false;
  if (root.contains(target)) return true;
  const nothingFocused = target === document.body || target === document.documentElement;
  return nothingFocused && activeEditor === root;
}

/** Tracks whether this editor was used last and returns that state. */
export function useEditorActivity(rootRef: RefObject<HTMLElement | null>): boolean {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const update = (inside: boolean) => {
      if (inside) activeEditor = root;
      else if (activeEditor === root) activeEditor = null;
      setActive(inside);
    };
    const track = (event: Event) => update(root.contains(event.target as Node));
    update(root.contains(document.activeElement));
    document.addEventListener('pointerdown', track, true);
    document.addEventListener('focusin', track, true);
    return () => {
      document.removeEventListener('pointerdown', track, true);
      document.removeEventListener('focusin', track, true);
      if (activeEditor === root) activeEditor = null;
    };
  }, [rootRef]);
  return active;
}

/** Listens for keydown events that belong to the editor containing `ref`. */
export function useEditorKeyDown(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  handler: (event: KeyboardEvent) => void,
) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const root = ref.current?.closest<HTMLElement>(`.${EDITOR_ROOT_CLASS}`) ?? null;
      if (isEventForEditor(event, root)) handlerRef.current(event);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ref, enabled]);
}
