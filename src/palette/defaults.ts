import defaultPaletteJson from './defaultPalette.json';
import { validatePaletteConfig } from './validatePaletteConfig';
import type { PaletteConfig } from './schema';
import type { BpmnNodeType } from '../model/types';

/** Icon used for an element when none is chosen, keyed by element type (the registry name). */
const DEFAULT_ICON_BY_NODE_TYPE: Record<BpmnNodeType, string> = {
  startEvent: 'Play',
  endEvent: 'Flag',
  serviceTask: 'Cog',
  externalTask: 'Globe',
  exclusiveGateway: 'GitBranch',
  parallelGateway: 'GitFork',
  inclusiveGateway: 'Split',
  eventBasedGateway: 'Pentagon',
  userTask: 'UserRound',
  timerEvent: 'Timer',
  scheduleEvent: 'CalendarClock',
  messageEvent: 'Mail',
  callActivity: 'Workflow',
  subProcess: 'Layers',
};

export function defaultIconForNodeType(nodeType: BpmnNodeType): string {
  return DEFAULT_ICON_BY_NODE_TYPE[nodeType] ?? 'Circle';
}

/** Returns a fresh copy of the built-in palette (AC3.5). */
export function createDefaultPalette(): PaletteConfig {
  const result = validatePaletteConfig(defaultPaletteJson);
  if (!result.ok) {
    // The built-in palette is part of the code base, so this is a programming error.
    throw new Error(
      `Built-in palette is invalid: ${result.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`,
    );
  }
  return structuredClone(result.config);
}
