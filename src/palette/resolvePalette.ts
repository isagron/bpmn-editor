import { getConverterByBpmnType } from '../bpmn/converters';
import type { BpmnNodeType } from '../model/types';
import { toCssColor } from './colors';
import {
  isPaletteFolder,
  type PaletteConfig,
  type PaletteElement,
  type PaletteFolder,
  type PaletteNode,
} from './schema';

/** Shown when neither the element nor any ancestor folder sets a color. */
export const FALLBACK_PALETTE_COLOR = 'var(--text-secondary)';

export interface ResolvedPaletteFolder {
  kind: 'folder';
  id: string;
  label: string;
  icon?: string;
  /** CSS color after inheritance. */
  color: string;
  children: ResolvedPaletteNode[];
}

export interface ResolvedPaletteElement {
  kind: 'element';
  id: string;
  label: string;
  bpmnType: string;
  eventDefinition?: PaletteElement['eventDefinition'];
  taskDefinition?: PaletteElement['taskDefinition'];
  nodeType: BpmnNodeType;
  icon: string;
  defaultName?: string;
  hostRef?: string;
  gatewayMode?: PaletteElement['gatewayMode'];
  inputs?: PaletteElement['inputs'];
  outputs?: PaletteElement['outputs'];
  actions?: PaletteElement['actions'];
  /** CSS color after inheritance: the element's own color, else the nearest folder color. */
  color: string;
}

export type ResolvedPaletteNode = ResolvedPaletteFolder | ResolvedPaletteElement;

/**
 * Turns a validated palette into a render tree. Applies color inheritance (R3.7):
 * an element uses its own color, otherwise the nearest ancestor folder color.
 * Elements whose BPMN type is unknown are skipped; validation reports them first.
 */
export function resolvePaletteTree(config: PaletteConfig): ResolvedPaletteFolder[] {
  return config.categories.map((category) => resolveFolder(category, undefined));
}

function resolveFolder(folder: PaletteFolder, inheritedColor: string | undefined): ResolvedPaletteFolder {
  const ownColor = folder.color ? toCssColor(folder.color) : undefined;
  const color = ownColor ?? inheritedColor ?? FALLBACK_PALETTE_COLOR;

  return {
    kind: 'folder',
    id: folder.id,
    label: folder.label,
    icon: folder.icon,
    color,
    children: resolveChildren(folder.children, color),
  };
}

function resolveChildren(children: PaletteNode[], folderColor: string): ResolvedPaletteNode[] {
  const resolved: ResolvedPaletteNode[] = [];
  for (const child of children) {
    if (isPaletteFolder(child)) {
      resolved.push(resolveFolder(child, folderColor));
      continue;
    }
    const converter = getConverterByBpmnType(child.bpmnType, child.eventDefinition, child.taskDefinition);
    if (!converter) continue;
    resolved.push({
      kind: 'element',
      id: child.id,
      label: child.label,
      bpmnType: child.bpmnType,
      eventDefinition: child.eventDefinition,
      ...(child.taskDefinition ? { taskDefinition: child.taskDefinition } : {}),
      nodeType: converter.nodeType,
      icon: child.icon,
      defaultName: child.defaultName,
      ...(child.hostRef ? { hostRef: child.hostRef } : {}),
      ...(child.gatewayMode ? { gatewayMode: child.gatewayMode } : {}),
      ...(child.inputs ? { inputs: child.inputs } : {}),
      ...(child.outputs ? { outputs: child.outputs } : {}),
      ...(child.actions ? { actions: child.actions } : {}),
      color: child.color ? toCssColor(child.color) : folderColor,
    });
  }
  return resolved;
}

/** Every element in the tree, in document order. Used by the command palette and tests. */
export function flattenPaletteElements(nodes: ResolvedPaletteNode[]): ResolvedPaletteElement[] {
  const out: ResolvedPaletteElement[] = [];
  for (const node of nodes) {
    if (node.kind === 'element') {
      out.push(node);
    } else {
      out.push(...flattenPaletteElements(node.children));
    }
  }
  return out;
}