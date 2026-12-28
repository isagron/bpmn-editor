import { useCallback, useMemo, useRef, useState } from 'react';
import {
  amendHistory,
  createHistory,
  pushHistory,
  redoHistory,
  replaceHistory,
  undoHistory,
  type HistoryState,
  type HistoryStep,
  type HostEntryRecord,
  type PushOptions,
} from './historyModel';

/**
 * React wrapper around the history model. The state lives in a ref that every operation
 * updates synchronously, so callers (and host commands) always read the latest state.
 */
export function useHistory<T>(initialPresent: T | (() => T)) {
  const ref = useRef<HistoryState<T> | null>(null);
  if (ref.current === null) {
    ref.current = createHistory(
      typeof initialPresent === 'function' ? (initialPresent as () => T)() : initialPresent,
    );
  }
  const [, setVersion] = useState(0);

  const apply = useCallback((next: HistoryState<T>) => {
    ref.current = next;
    setVersion((v) => v + 1);
  }, []);

  const getPresent = useCallback((): T => ref.current!.present.state, []);
  const canUndoNow = useCallback(() => ref.current!.past.length > 0, []);
  const canRedoNow = useCallback(() => ref.current!.future.length > 0, []);

  const push = useCallback(
    (state: T, options?: PushOptions<T>) => apply(pushHistory(ref.current!, state, options)),
    [apply],
  );

  const amend = useCallback(
    (state: T, hostEntries?: HostEntryRecord[]) => apply(amendHistory(ref.current!, state, hostEntries)),
    [apply],
  );

  const replace = useCallback((state: T) => apply(replaceHistory(ref.current!, state)), [apply]);

  const undo = useCallback((): HistoryStep<T> | null => {
    const result = undoHistory(ref.current!);
    if (!result) return null;
    apply(result.history);
    return result.step;
  }, [apply]);

  const redo = useCallback((): HistoryStep<T> | null => {
    const result = redoHistory(ref.current!);
    if (!result) return null;
    apply(result.history);
    return result.step;
  }, [apply]);

  const reset = useCallback((state: T) => apply(createHistory(state)), [apply]);

  const current = ref.current;
  const present = current.present.state;
  const canUndo = current.past.length > 0;
  const canRedo = current.future.length > 0;

  const operations = useMemo(
    () => ({ getPresent, canUndoNow, canRedoNow, push, amend, replace, undo, redo, reset }),
    [getPresent, canUndoNow, canRedoNow, push, amend, replace, undo, redo, reset],
  );

  return { ...operations, present, canUndo, canRedo };
}
