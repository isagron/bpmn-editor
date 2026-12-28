import type { PaletteConfig, PaletteElement, PaletteFolder, PaletteNode } from './schema';
import { isPaletteFolder } from './schema';

/** Every id used in the palette tree, folders and elements alike. */
export function collectPaletteIds(config: PaletteConfig): Set<string> {
  const ids = new Set<string>();
  const visit = (nodes: PaletteNode[]) => {
    for (const node of nodes) {
      ids.add(node.id);
      if (isPaletteFolder(node)) visit(node.children);
    }
  };
  visit(config.categories);
  return ids;
}

/** Finds a folder (root category or nested) by id. */
export function findPaletteFolder(config: PaletteConfig, folderId: string): PaletteFolder | undefined {
  const search = (nodes: PaletteNode[]): PaletteFolder | undefined => {
    for (const node of nodes) {
      if (!isPaletteFolder(node)) continue;
      if (node.id === folderId) return node;
      const found = search(node.children);
      if (found) return found;
    }
    return undefined;
  };
  return search(config.categories);
}

/** Returns an id that is not used in the palette, derived from `base`. */
export function createUniquePaletteId(base: string, existing: Set<string>): string {
  if (!existing.has(base)) return base;
  let index = 2;
  while (existing.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

/**
 * Adds an element to a folder anywhere in the tree. Returns a new config; the input is
 * not mutated. If the folder does not exist, the config is returned unchanged.
 */
export function addElementToFolder(
  config: PaletteConfig,
  folderId: string,
  element: PaletteElement,
): PaletteConfig {
  let found = false;
  const mapFolder = (folder: PaletteFolder): PaletteFolder => {
    if (folder.id === folderId) {
      found = true;
      return { ...folder, children: [...folder.children, element] };
    }
    return { ...folder, children: mapChildren(folder.children) };
  };
  const mapChildren = (nodes: PaletteNode[]): PaletteNode[] =>
    nodes.map((node) => (isPaletteFolder(node) ? mapFolder(node) : node));

  const categories = config.categories.map(mapFolder);
  return found ? { ...config, categories } : config;
}

/** Removes an element or folder (with its children) from the tree. */
export function removePaletteNode(config: PaletteConfig, nodeId: string): PaletteConfig {
  const filterNodes = (nodes: PaletteNode[]): PaletteNode[] =>
    nodes
      .filter((node) => node.id !== nodeId)
      .map((node) => (isPaletteFolder(node) ? { ...node, children: filterNodes(node.children) } : node));

  return {
    ...config,
    categories: config.categories
      .filter((category) => category.id !== nodeId)
      .map((category) => ({ ...category, children: filterNodes(category.children) })),
  };
}
