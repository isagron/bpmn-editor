import { createContext } from 'react';
import type { CustomIconLibrary } from '@/palette';
import type { ElementState } from './elementStates';

export interface ElementStatesView {
  /** States shown, by node id. */
  byNode: ReadonlyMap<string, readonly ElementState[]>;
  library: CustomIconLibrary;
}

export const ElementStatesContext = createContext<ElementStatesView | null>(null);
