import { addElementToFolder, collectPaletteIds, findPaletteFolder } from './editPalette';
import { isPaletteFolder, type PaletteConfig, type PaletteElement, type PaletteNode } from './schema';

/**
 * Revision of the built-in palette. Saved palettes record the revision they were upgraded to,
 * so each upgrade runs once and never restores an element the user removed later.
 *
 * Revision 1: Inputs, Events, Flow Control and Actions as first shipped.
 * Revision 2: Timer, Schedule and Message events, Nested Workflow and Inline Sub-Process.
 * Revision 3: separate fork and join entries for gateways.
 */
export const PALETTE_REVISION = 3;

/** Elements added in revision 2. Only these are merged into saved palettes. */
export const REVISION_2_ELEMENT_IDS: readonly string[] = [
  'timer',
  'schedule',
  'message',
  'action-nested-workflow',
  'action-inline-sub-process',
];

/** Finds the folder id and element for every element in a palette whose ID is in `ids`. */
function findElementsById(
  nodes: PaletteNode[],
  ids: ReadonlySet<string>,
  folderId?: string,
  out: { folderId: string; element: PaletteElement }[] = [],
): { folderId: string; element: PaletteElement }[] {
  for (const node of nodes) {
    if (isPaletteFolder(node)) {
      findElementsById(node.children, ids, node.id, out);
    } else if (folderId && ids.has(node.id)) {
      out.push({ folderId, element: node });
    }
  }
  return out;
}

/**
 * Adds the revision-2 built-in elements that a saved palette does not have yet, each into the
 * folder it belongs to in the built-in palette. Everything else in the saved palette is kept as is.
 * An element is skipped when its folder no longer exists.
 */
export function addRevision2Elements(saved: PaletteConfig, builtIn: PaletteConfig): PaletteConfig {
  const wanted = new Set(REVISION_2_ELEMENT_IDS);
  const missingFromSaved = new Set(
    [...wanted].filter((id) => !collectPaletteIds(saved).has(id)),
  );

  let next = saved;
  for (const { folderId, element } of findElementsById(builtIn.categories, missingFromSaved)) {
    if (!findPaletteFolder(next, folderId)) continue;
    next = addElementToFolder(next, folderId, element);
  }
  return next;
}

const REVISION_3_GATEWAYS = [
  { id: 'parallel', oldLabel: 'Parallel' },
  { id: 'multi-router', oldLabel: 'Multi Router' },
];

/**
 * Turns each built-in gateway entry into its fork entry and adds the join entry after it.
 * An entry the user removed stays removed.
 */
export function addRevision3Elements(saved: PaletteConfig, builtIn: PaletteConfig): PaletteConfig {
  const ids = collectPaletteIds(saved);
  const find = (id: string) => findElementsById(builtIn.categories, new Set([id]))[0]?.element;

  const upgrade = (nodes: PaletteNode[]): PaletteNode[] =>
    nodes.flatMap((node): PaletteNode[] => {
      if (isPaletteFolder(node)) return [{ ...node, children: upgrade(node.children) }];
      const entry = REVISION_3_GATEWAYS.find((g) => g.id === node.id);
      const fork = entry && find(entry.id);
      const joinEntry = entry && find(`${entry.id}-join`);
      if (!entry || !fork || !joinEntry || node.bpmnType !== fork.bpmnType || node.gatewayMode) return [node];
      const upgraded: PaletteElement = {
        ...node,
        label: node.label === entry.oldLabel ? fork.label : node.label,
        gatewayMode: 'fork',
      };
      if (ids.has(joinEntry.id)) return [upgraded];
      ids.add(joinEntry.id);
      return [upgraded, { ...joinEntry }];
    });

  return {
    ...saved,
    categories: saved.categories.map((category) => ({ ...category, children: upgrade(category.children) })),
  };
}
