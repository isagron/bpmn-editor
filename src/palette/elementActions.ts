import { checkCustomIconSvg, isValidCustomIconId } from './customIcons';
import { customIconIdFromRef, isCustomIconRef, isPaletteIconName } from './iconRegistry';

/** Built-in icons for host actions, in addition to every palette icon. */
export const ACTION_ICON_NAMES = [
  'Save',
  'Plus',
  'Pencil',
  'Trash2',
  'Copy',
  'RefreshCw',
  'Download',
  'Upload',
  'Rocket',
  'Share2',
  'Info',
  'Eye',
  'ExternalLink',
  'Link',
  'Search',
  'History',
  'Check',
  'CircleHelp',
  'Star',
  'Archive',
] as const;

export type ActionIconName = (typeof ACTION_ICON_NAMES)[number];

const ACTION_ICON_SET: ReadonlySet<string> = new Set(ACTION_ICON_NAMES);

export function isActionIconName(name: string): name is ActionIconName {
  return ACTION_ICON_SET.has(name);
}

export function isInlineSvg(icon: string): boolean {
  return icon.trimStart().startsWith('<');
}

/** Whether the editor can show `icon` on a host action. */
export function isSupportedActionIcon(icon: string): boolean {
  if (isInlineSvg(icon)) return checkCustomIconSvg(icon).ok;
  if (isCustomIconRef(icon)) return isValidCustomIconId(customIconIdFromRef(icon));
  return isPaletteIconName(icon) || isActionIconName(icon);
}

/** A host action shown as an icon in the menu above an element. Clicking it publishes `action.triggered`. */
export interface ElementAction {
  /** Tooltip and accessible name of the icon. */
  label: string;
  /** A palette icon name, an action icon name such as `Save`, `custom:<iconId>`, or SVG markup. */
  icon: string;
  /** Identifier reported in the event, unique within the element. Defaults to the label. */
  id?: string;
}

export type ResolvedElementAction = ElementAction & { id: string };

const ACTION_KEYS = ['id', 'label', 'icon'];
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/**
 * Problems in one list of element actions. With `customIconIds`, a `custom:` icon must exist
 * there, as it must for the other icons of a palette.
 */
export function checkElementActions(
  value: unknown,
  path: string,
  customIconIds?: ReadonlySet<string>,
): { path: string; message: string }[] {
  if (!Array.isArray(value)) return [{ path, message: 'must be an array of actions.' }];
  const problems: { path: string; message: string }[] = [];
  const add = (at: string, message: string) => problems.push({ path: at, message });
  const seen = new Set<string>();
  value.forEach((action: unknown, index) => {
    const at = `${path}[${index}]`;
    if (typeof action !== 'object' || action === null || Array.isArray(action)) {
      add(at, 'an action must be an object with a "label" and an "icon".');
      return;
    }
    const { id, label, icon } = action as Record<string, unknown>;
    for (const key of Object.keys(action)) {
      if (!ACTION_KEYS.includes(key)) add(`${at}.${key}`, `unknown setting "${key}".`);
    }
    if (!isText(label)) add(`${at}.label`, 'label must be a non-empty string.');
    if (id !== undefined && !isText(id)) add(`${at}.id`, 'id must be a non-empty string.');
    const effective = id === undefined ? label : id;
    if (isText(effective)) {
      if (seen.has(effective)) add(`${at}.${id === undefined ? 'label' : 'id'}`, `action id "${effective}" is used twice.`);
      seen.add(effective);
    }
    if (!isText(icon)) {
      add(`${at}.icon`, 'icon is required.');
    } else if (isInlineSvg(icon)) {
      const check = checkCustomIconSvg(icon);
      if (!check.ok) add(`${at}.icon`, check.reason);
    } else if (!isSupportedActionIcon(icon)) {
      add(`${at}.icon`, `icon "${icon}" is not a known icon name.`);
    } else if (customIconIds && isCustomIconRef(icon) && !customIconIds.has(customIconIdFromRef(icon))) {
      add(`${at}.icon`, `custom icon "${customIconIdFromRef(icon)}" does not exist in the icon library.`);
    }
  });
  return problems;
}

/** Copies a checked list and fills in missing ids. */
export function resolveElementActions(actions: readonly ElementAction[]): ResolvedElementAction[] {
  return actions.map(({ id, label, icon }) => ({ id: id ?? label, label, icon }));
}
