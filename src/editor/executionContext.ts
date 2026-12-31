import { createContext } from 'react';
import type { ElementExecution, ExecutionOverlay } from './executionOverlay';

export interface ExecutionView {
  /** True while the canvas is in execution mode. Overlay data is drawn only then. */
  execution: boolean;
  overlay: ExecutionOverlay;
  path: ReadonlySet<string>;
}

export const EMPTY_EXECUTION_VIEW: ExecutionView = {
  execution: false,
  overlay: { workflow: null, elements: {}, path: [] },
  path: new Set(),
};

export const ExecutionContext = createContext<ExecutionView>(EMPTY_EXECUTION_VIEW);

export function elementExecutionOf(view: ExecutionView, id: string | null): ElementExecution | undefined {
  if (!view.execution || !id) return undefined;
  return view.overlay.elements[id];
}
