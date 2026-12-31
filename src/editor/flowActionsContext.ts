import { createContext } from 'react';

export interface FlowActions {
  /** Changes the default flow through the editor's undo timeline. */
  setDefault: (edgeId: string, isDefault: boolean) => void;
  select: (edgeId: string) => void;
  /** The flow whose label is being edited on the canvas. */
  editingId?: string | null;
  startEdit?: (edgeId: string) => void;
  /** Saves the label. An unchanged label changes nothing. */
  commitEdit?: (edgeId: string, name: string) => void;
  cancelEdit?: () => void;
}

/** Lets the controls on a flow act through the editor. */
export const FlowActionsContext = createContext<FlowActions | null>(null);
