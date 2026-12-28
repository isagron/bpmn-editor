/**
 * Custom icons (Story 3, R3.5a to R3.5c). SVG only, at most 20 KB. Icons live in a shared
 * library in browser storage, and are rendered as CSS masks so their markup never enters the DOM.
 */

export const MAX_CUSTOM_ICON_BYTES = 20 * 1024;
export const CUSTOM_ICON_LIBRARY_STORAGE_KEY = 'bpmn-editor-icon-library';

export interface CustomIcon {
  id: string;
  name: string;
  svg: string;
}

/** Icons keyed by id. */
export type CustomIconLibrary = Record<string, CustomIcon>;

export type IconCheckResult = { ok: true } | { ok: false; reason: string };

const ICON_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

export function isValidCustomIconId(id: string): boolean {
  return ICON_ID_PATTERN.test(id);
}

/** Checks a file before its contents are read. Only SVG files up to the size limit pass. */
export function checkCustomIconFile(file: { name: string; type: string; size: number }): IconCheckResult {
  const isSvgName = file.name.toLowerCase().endsWith('.svg');
  const isSvgType = file.type === 'image/svg+xml';
  if (!isSvgName && !isSvgType) {
    return { ok: false, reason: 'Only SVG files can be uploaded as icons.' };
  }
  if (file.size > MAX_CUSTOM_ICON_BYTES) {
    return { ok: false, reason: `This file is ${formatKb(file.size)}. The limit is 20 KB.` };
  }
  return { ok: true };
}

/** Checks SVG text: size, root element, and no script or event handler attributes. */
export function checkCustomIconSvg(svg: string): IconCheckResult {
  const bytes = new TextEncoder().encode(svg).length;
  if (bytes > MAX_CUSTOM_ICON_BYTES) {
    return { ok: false, reason: `This icon is ${formatKb(bytes)}. The limit is 20 KB.` };
  }

  const body = svg
    .replace(/^\uFEFF/, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();

  if (!/^<svg[\s>]/i.test(body)) {
    return { ok: false, reason: 'The file is not an SVG image. The root element must be <svg>.' };
  }
  if (/<script[\s>]/i.test(body) || /\son[a-z]+\s*=/i.test(body)) {
    return { ok: false, reason: 'SVG icons cannot contain scripts or event handlers.' };
  }
  return { ok: true };
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/** Id derived from a file name, unique among `existing`. */
export function createCustomIconId(fileName: string, existing: ReadonlySet<string> | ReadonlyArray<string>): string {
  const taken = new Set(existing);
  const base =
    fileName
      .replace(/\.svg$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'icon';
  if (!taken.has(base)) return base;
  let index = 2;
  while (taken.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

/** Converts SVG text into a CSS `url()` usable as a mask image. */
export function svgToMaskUrl(svg: string): string {
  const withNamespace = /xmlns=/.test(svg)
    ? svg
    : svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(withNamespace)}")`;
}

export function customIconRef(id: string): string {
  return `custom:${id}`;
}

// --- Shared library in browser storage ---

function isStoredIcon(value: unknown): value is CustomIcon {
  if (typeof value !== 'object' || value === null) return false;
  const icon = value as CustomIcon;
  return (
    typeof icon.id === 'string' &&
    isValidCustomIconId(icon.id) &&
    typeof icon.name === 'string' &&
    typeof icon.svg === 'string' &&
    checkCustomIconSvg(icon.svg).ok
  );
}

/** Reads the shared library. Entries that fail the checks are dropped. */
export function parseCustomIconLibrary(value: unknown): CustomIconLibrary {
  const library: CustomIconLibrary = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return library;
  for (const entry of Object.values(value as Record<string, unknown>)) {
    if (isStoredIcon(entry)) library[entry.id] = entry;
  }
  return library;
}

export function loadCustomIconLibrary(): CustomIconLibrary {
  try {
    const raw = localStorage.getItem(CUSTOM_ICON_LIBRARY_STORAGE_KEY);
    return raw ? parseCustomIconLibrary(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export function saveCustomIconLibrary(library: CustomIconLibrary): void {
  try {
    localStorage.setItem(CUSTOM_ICON_LIBRARY_STORAGE_KEY, JSON.stringify(library));
  } catch {
    // Storage can be full or disabled. The icon still works for this session.
  }
}
