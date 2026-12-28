import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { COMMIT_DELAY_MS, CommitRegistryContext } from './commitRegistry';

interface CommittedFieldOptions {
  /** A draft that fails this check is shown but never committed. */
  isValid?: (value: string) => boolean;
  delayMs?: number;
}

/**
 * A text field draft that commits after a pause in typing, on blur, or when the editor flushes
 * pending edits. One commit is one undo step and one event, whatever the number of keystrokes.
 */
export function useCommittedField(
  value: string,
  commit: (next: string) => void,
  options: CommittedFieldOptions = {},
) {
  const registry = useContext(CommitRegistryContext);
  const [draft, setDraftState] = useState(value);
  const draftRef = useRef(value);
  const pendingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const valueRef = useRef(value);
  valueRef.current = value;
  const isValidRef = useRef(options.isValid);
  isValidRef.current = options.isValid;
  const delayMs = options.delayMs ?? COMMIT_DELAY_MS;

  // A value changed elsewhere (undo, a host command) replaces the draft unless the user is typing.
  useEffect(() => {
    if (pendingRef.current) return;
    draftRef.current = value;
    setDraftState(value);
  }, [value]);

  const flush = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!pendingRef.current) return;
    pendingRef.current = false;
    const next = draftRef.current;
    if (isValidRef.current && !isValidRef.current(next)) return;
    if (next !== valueRef.current) commitRef.current(next);
  }, []);

  useEffect(() => {
    const unregister = registry?.register(flush);
    return () => {
      flush();
      unregister?.();
    };
  }, [registry, flush]);

  const setDraft = useCallback(
    (next: string) => {
      draftRef.current = next;
      setDraftState(next);
      pendingRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, delayMs);
    },
    [flush, delayMs],
  );

  return { draft, setDraft, flush };
}
