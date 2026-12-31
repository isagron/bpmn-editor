import { customIconIdFromRef, isCustomIconRef } from './iconRegistry';
import { isValidCustomIconId, type CustomIcon, type CustomIconLibrary } from './customIcons';
import { isPaletteFolder, type PaletteConfig, type PaletteNode } from './schema';

/** Every icon reference used in the palette tree: folders, elements and their actions. */
export function collectIconRefs(config: PaletteConfig): Set<string> {
  const refs = new Set<string>();
  const visit = (nodes: PaletteNode[]) => {
    for (const node of nodes) {
      refs.add(node.icon ?? '');
      if (isPaletteFolder(node)) visit(node.children);
      else for (const action of node.actions ?? []) refs.add(action.icon);
    }
  };
  visit(config.categories);
  refs.delete('');
  return refs;
}

/**
 * Builds the palette document written by Export palette JSON. Every custom icon the palette
 * uses is embedded, so the file stays portable (OQ-10). Unused library icons are left out.
 */
export function buildPaletteDocument(config: PaletteConfig, library: CustomIconLibrary): PaletteConfig {
  const customIcons: NonNullable<PaletteConfig['customIcons']> = {};
  for (const ref of collectIconRefs(config)) {
    if (!isCustomIconRef(ref)) continue;
    const id = customIconIdFromRef(ref);
    const icon = library[id];
    if (icon) customIcons[id] = { name: icon.name, svg: icon.svg };
  }

  const { version, categories } = config;
  return Object.keys(customIcons).length > 0
    ? { version, categories, customIcons }
    : { version, categories };
}

/**
 * Splits embedded icons out of a validated palette. The palette keeps only its tree;
 * the icons are returned so the caller can add the missing ones to the shared library.
 */
export function splitEmbeddedIcons(config: PaletteConfig): { config: PaletteConfig; icons: CustomIcon[] } {
  const { version, categories } = config;
  const icons: CustomIcon[] = Object.entries(config.customIcons ?? {})
    .filter(([id]) => isValidCustomIconId(id))
    .map(([id, icon]) => ({ id, name: icon.name, svg: icon.svg }));
  return { config: { version, categories }, icons };
}

/** Adds embedded icons whose ids are not already in the library. Existing icons win. */
export function mergeMissingIcons(library: CustomIconLibrary, icons: CustomIcon[]): CustomIconLibrary {
  const next = { ...library };
  for (const icon of icons) {
    if (!next[icon.id]) next[icon.id] = icon;
  }
  return next;
}
