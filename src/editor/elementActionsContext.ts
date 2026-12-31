import { createContext } from 'react';
import type { CustomIconLibrary, ResolvedElementAction } from '@/palette';

export interface ElementActionsMenu {
  /** Custom actions by node id. Nodes without actions are absent. */
  byNode: ReadonlyMap<string, readonly ResolvedElementAction[]>;
  library: CustomIconLibrary;
  trigger: (nodeId: string, action: ResolvedElementAction) => void;
}

export const ElementActionsContext = createContext<ElementActionsMenu | null>(null);
