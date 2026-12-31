/**
 * Icon names a palette JSON may reference. Each name must also have a component in
 * `src/editor/icons/iconLibrary.ts`; that file is typed against this list.
 * Keeping the list curated avoids bundling all ~1,600 Lucide icons.
 */
export const PALETTE_ICON_NAMES = [
  'Play',
  'Flag',
  'Cog',
  'GitBranch',
  'GitFork',
  'Split',
  'GitMerge',
  'Merge',
  'Pentagon',
  'UserRound',
  'CreditCard',
  'Zap',
  'Folder',
  'FolderOpen',
  'Mail',
  'Clock',
  'Timer',
  'CalendarClock',
  'MessageSquare',
  'Workflow',
  'Layers',
  'Send',
  'Database',
  'Globe',
  'Shield',
  'Package',
  'Users',
  'FileText',
  'Hourglass',
  'Bell',
  'Box',
  'Wallet',
  'Receipt',
  'Truck',
  'ShoppingCart',
  'Briefcase',
  'Settings',
  'Circle',
  'Network',
  'Inbox',
  'Phone',
  'Bot',
] as const;

export type PaletteIconName = (typeof PALETTE_ICON_NAMES)[number];

export const CUSTOM_ICON_PREFIX = 'custom:';

const ICON_NAME_SET: ReadonlySet<string> = new Set(PALETTE_ICON_NAMES);

export function isPaletteIconName(name: string): name is PaletteIconName {
  return ICON_NAME_SET.has(name);
}

export function isCustomIconRef(ref: string): boolean {
  return ref.startsWith(CUSTOM_ICON_PREFIX);
}

export function customIconIdFromRef(ref: string): string {
  return ref.slice(CUSTOM_ICON_PREFIX.length);
}
