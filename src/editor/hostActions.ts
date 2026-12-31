import type { ActionTriggeredDetail, EditorMenu } from '@/events/types';
import { isSupportedActionIcon } from '@/palette/elementActions';

export { ACTION_ICON_NAMES, isActionIconName, isInlineSvg, type ActionIconName } from '@/palette/elementActions';

/** An action the host adds to an editor menu. Clicking it publishes `action.triggered`. */
export interface EditorAction {
  /** Text shown to the user. Required. */
  label: string;
  /**
   * A palette icon name, an action icon name such as `Save`, `custom:<iconId>` for a custom
   * palette icon, or SVG markup.
   */
  icon?: string;
  /** Identifier reported in the event, unique within its menu. Defaults to the label. */
  id?: string;
}

/** Host actions for each editor menu, in display order. */
export interface EditorActions {
  /** Menu in the palette header. */
  palette?: EditorAction[];
  /** Menu on every palette category, including nested folders. */
  category?: EditorAction[];
  /** Buttons in the menu bar above the canvas. */
  toolbar?: EditorAction[];
}

export type ResolvedEditorAction = EditorAction & { id: string };
export type ResolvedEditorActions = Record<EditorMenu, ResolvedEditorAction[]>;

export const EDITOR_MENUS: readonly EditorMenu[] = ['palette', 'category', 'toolbar'];

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function warn(path: string, message: string) {
  console.warn(`[bpmn-editor] ${path}: ${message}`);
}

/** Drops actions without a label or with a repeated id, and icons the editor cannot show. */
export function resolveEditorActions(actions?: EditorActions): ResolvedEditorActions {
  const resolved: ResolvedEditorActions = { palette: [], category: [], toolbar: [] };
  for (const menu of EDITOR_MENUS) {
    const list = actions?.[menu];
    if (list === undefined) continue;
    if (!Array.isArray(list)) {
      warn(`actions.${menu}`, 'must be an array.');
      continue;
    }
    const seen = new Set<string>();
    list.forEach((action, index) => {
      const path = `actions.${menu}[${index}]`;
      if (!isText(action?.label)) {
        warn(path, 'skipped because "label" is required.');
        return;
      }
      const id = isText(action.id) ? action.id : action.label;
      if (seen.has(id)) {
        warn(path, `skipped because id "${id}" is already used in this menu.`);
        return;
      }
      seen.add(id);
      const entry: ResolvedEditorAction = { id, label: action.label };
      if (action.icon !== undefined && action.icon !== null) {
        if (isText(action.icon) && isSupportedActionIcon(action.icon)) entry.icon = action.icon;
        else warn(path, 'the icon is not supported, so the action is shown without it.');
      }
      resolved[menu].push(entry);
    });
  }
  return resolved;
}

export function toActionDetail(
  menu: EditorMenu,
  action: ResolvedEditorAction,
  category?: { id: string; label: string },
): ActionTriggeredDetail {
  return {
    actionId: action.id,
    label: action.label,
    menu,
    ...(category ? { categoryId: category.id, categoryLabel: category.label } : {}),
  };
}

/** Detail of a click on a custom action of an element. */
export function toElementActionDetail(
  action: ResolvedEditorAction,
  element: { id: string; hostRef?: string },
): ActionTriggeredDetail {
  return { actionId: action.id, label: action.label, menu: 'element', elementId: element.id, hostRef: element.hostRef ?? null };
}

/**
 * How many leading actions fit in `space`. When some do not fit, room is kept for the
 * button that opens the rest.
 */
export function countFittingActions(widths: number[], space: number, gap: number, moreWidth: number): number {
  const total = widths.reduce((sum, width) => sum + width + gap, 0);
  if (total <= space) return widths.length;
  let used = moreWidth + gap;
  let count = 0;
  for (const width of widths) {
    used += width + gap;
    if (used > space) break;
    count += 1;
  }
  return count;
}
