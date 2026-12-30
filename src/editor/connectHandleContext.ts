import { createContext } from 'react';
import type { ConnectSide } from './connectedElement';

/** The outgoing point a new connected element starts from. */
export interface ConnectSource {
  nodeId: string;
  handleId: string;
  side: ConnectSide;
}

export interface ConnectHandleActions {
  /** The point whose menu is open. */
  active: ConnectSource | null;
  toggle: (source: ConnectSource, anchor: HTMLElement) => void;
}

/** Lets the plus button on a node open the editor's element menu. */
export const ConnectHandleContext = createContext<ConnectHandleActions | null>(null);

/** Pixels the pointer must move before a press on a connection point becomes a drag. */
export const CONNECT_DRAG_THRESHOLD = 5;
