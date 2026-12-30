import { createContext } from 'react';
import type { GatewayMode } from '@/model';

/** Lets the node menu change a gateway's mode through the editor's undo timeline. */
export const GatewayModeContext = createContext<((id: string, mode: GatewayMode) => void) | null>(null);
