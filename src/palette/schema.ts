/**
 * Palette configuration document (Story 3). A palette is a tree of folders.
 * A folder has `children`; an element is a leaf that has `bpmnType`.
 * A node can never be both.
 */

import type { ElementField } from '../model/elementFields';
import type { ElementAction } from './elementActions';

export const PALETTE_VERSION = 1 as const;

export interface PaletteFolder {
  id: string;
  label: string;
  /** Lucide icon name, or `custom:<iconId>` for an uploaded icon. */
  icon?: string;
  /** Design token name (for example `node-service`) or a hex value. */
  color?: string;
  children: PaletteNode[];
}

export interface PaletteElement {
  id: string;
  label: string;
  /** BPMN 2.0 element name, for example `bpmn:ServiceTask`. */
  bpmnType: string;
  /**
   * Required when `bpmnType` is shared by several element kinds, such as
   * `bpmn:IntermediateCatchEvent` for Timer, Schedule and Message.
   */
  eventDefinition?: 'timer' | 'schedule' | 'message';
  /** `external` turns a `bpmn:ServiceTask` into an external task. */
  taskDefinition?: 'external';
  /** Mode preset for an inclusive or parallel gateway. Defaults to `fork`. */
  gatewayMode?: 'fork' | 'join';
  icon: string;
  color?: string;
  /** Name given to the element when it is dropped on the canvas. */
  defaultName?: string;
  /**
   * The host's identifier for this element, unique across the palette. Elements dropped from
   * this entry keep it in events and in the BPMN file. Must not change once diagrams use it.
   */
  hostRef?: string;
  /** Input fields shown on the canvas. Requires `hostRef` and a task or sub-process type. */
  inputs?: ElementField[];
  /** Output fields shown on the canvas. Same rules as `inputs`. */
  outputs?: ElementField[];
  /** Host actions in the menu above the element, beside Delete. Requires `hostRef`. */
  actions?: ElementAction[];
}

export type PaletteNode = PaletteFolder | PaletteElement;

/** An SVG icon embedded in an exported palette, keyed by its id (OQ-10). */
export interface EmbeddedCustomIcon {
  name: string;
  svg: string;
}

export interface PaletteConfig {
  version: typeof PALETTE_VERSION;
  /** Root categories. Each root category is a folder. */
  categories: PaletteFolder[];
  /** Custom icons referenced by the palette. Written on export so the file stays portable. */
  customIcons?: Record<string, EmbeddedCustomIcon>;
}

export function isPaletteFolder(node: PaletteNode): node is PaletteFolder {
  return Array.isArray((node as PaletteFolder).children);
}

export function isPaletteElement(node: PaletteNode): node is PaletteElement {
  return typeof (node as PaletteElement).bpmnType === 'string';
}
