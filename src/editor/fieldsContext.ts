import { createContext } from 'react';
import type { FieldRef } from '@/model';
import type { LinkedField } from './fieldLinks';

export interface OpenFields {
  nodeId: string;
  /** Field to focus when the list opens. */
  focus?: FieldRef;
}

/** The field last clicked in the open list. */
export interface SelectedField {
  field: FieldRef;
  /** The other ends of its links. */
  linked: readonly LinkedField[];
}

export interface FieldsActions {
  open: OpenFields | null;
  selected?: SelectedField | null;
  /** Nodes at the other end of the selected field's links. */
  glowing?: ReadonlySet<string>;
  show: (open: OpenFields | null) => void;
  click: (nodeId: string, field: FieldRef) => void;
}

/** The one field list that may be open on the canvas. */
export const FieldsContext = createContext<FieldsActions | null>(null);
