import { getConverterByNodeType } from '../bpmn/converters';
import type { BpmnNodeType } from '../model/types';
import { addElementToFolder, collectPaletteIds, createUniquePaletteId } from './editPalette';
import { defaultIconForNodeType } from './defaults';
import type { PaletteConfig, PaletteFolder } from './schema';

/** Shape of the action templates stored before the palette was JSON-driven. */
export interface LegacyActionTemplate {
  id: string;
  name: string;
  type: BpmnNodeType;
}

export const LEGACY_ACTIONS_STORAGE_KEY = 'bpmn-editor-actions';
export const ACTIONS_FOLDER_ID = 'actions';

/** Reads legacy action templates from an unknown value. Malformed entries are skipped. */
export function parseLegacyActions(value: unknown): LegacyActionTemplate[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is LegacyActionTemplate =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as LegacyActionTemplate).id === 'string' &&
      typeof (item as LegacyActionTemplate).name === 'string' &&
      typeof (item as LegacyActionTemplate).type === 'string',
  );
}

/**
 * Moves legacy action templates into the Actions folder of a palette, as elements.
 * Templates whose id already exists in the palette are skipped, so running the
 * migration twice does not duplicate anything.
 */
export function migrateLegacyActions(
  config: PaletteConfig,
  actions: LegacyActionTemplate[],
): PaletteConfig {
  let next = config;
  if (!next.categories.some((c) => c.id === ACTIONS_FOLDER_ID)) {
    const folder: PaletteFolder = {
      id: ACTIONS_FOLDER_ID,
      label: 'Actions',
      icon: 'Zap',
      color: 'node-service',
      children: [],
    };
    next = { ...next, categories: [...next.categories, folder] };
  }

  for (const action of actions) {
    const converter = getConverterByNodeType(action.type);
    if (!converter) continue;

    const existing = collectPaletteIds(next);
    if (existing.has(action.id)) continue;

    next = addElementToFolder(next, ACTIONS_FOLDER_ID, {
      id: createUniquePaletteId(action.id, existing),
      label: action.name,
      bpmnType: converter.bpmnType,
      icon: defaultIconForNodeType(converter.nodeType),
      defaultName: action.name,
    });
  }

  return next;
}
