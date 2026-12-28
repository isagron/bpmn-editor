import { createContext } from 'react';

/**
 * Fields that hold an edit not yet committed register a flush here. The editor flushes them
 * all before anything that must see the latest value: undo, redo, a host command, export.
 */
export interface CommitRegistry {
  register(flush: () => void): () => void;
  flushAll(): void;
}

export function createCommitRegistry(): CommitRegistry {
  const flushes = new Set<() => void>();
  return {
    register(flush) {
      flushes.add(flush);
      return () => {
        flushes.delete(flush);
      };
    },
    flushAll() {
      for (const flush of [...flushes]) flush();
    },
  };
}

export const CommitRegistryContext = createContext<CommitRegistry | null>(null);

/** How long a text field waits after the last keystroke before it commits. */
export const COMMIT_DELAY_MS = 500;
