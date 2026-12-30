/**
 * Colors in a palette are either a design token name (R3.6, for example `node-service`)
 * or a hex value. Tokens resolve to the CSS variables defined in `src/editor/styles.css`.
 */
export const COLOR_TOKENS = [
  'accent',
  'node-start',
  'node-end',
  'node-service',
  'node-decision',
  'node-parallel',
  'node-router',
  'node-user',
  'node-catch',
  'danger',
] as const;

export type ColorToken = (typeof COLOR_TOKENS)[number];

const TOKEN_SET: ReadonlySet<string> = new Set(COLOR_TOKENS);
const HEX_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function isColorToken(value: string): value is ColorToken {
  return TOKEN_SET.has(value);
}

export function isHexColor(value: string): boolean {
  return HEX_PATTERN.test(value);
}

export function isValidColorValue(value: string): boolean {
  return isColorToken(value) || isHexColor(value);
}

/** Converts a palette color value into a CSS color string usable in `style`. */
export function toCssColor(value: string): string {
  return isColorToken(value) ? `var(--${value})` : value;
}

/** Soft tint of a CSS color, used for icon tile backgrounds. */
export function toSoftCssColor(cssColor: string): string {
  return `color-mix(in srgb, ${cssColor} 14%, transparent)`;
}
