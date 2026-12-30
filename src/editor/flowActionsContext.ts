import { createContext } from 'react';

export interface FlowActions {
  /** Changes the default flow through the editor's undo timeline. */
  setDefault: (edgeId: string, isDefault: boolean) => void;
  select: (edgeId: string) => void;
}

/** Lets the controls on a flow act through the editor. */
export const FlowActionsContext = createContext<FlowActions | null>(null);
