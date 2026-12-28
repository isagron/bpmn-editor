import { describe, expect, it } from 'vitest';
import {
  buildPaletteDocument,
  checkCustomIconFile,
  checkCustomIconSvg,
  createCustomIconId,
  createDefaultPalette,
  addElementToFolder,
  MAX_CUSTOM_ICON_BYTES,
  mergeMissingIcons,
  parseCustomIconLibrary,
  parsePaletteJson,
  splitEmbeddedIcons,
  svgToMaskUrl,
  validatePaletteConfig,
  type CustomIconLibrary,
} from '../index';

const SMALL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>';

describe('checkCustomIconFile (R3.5a)', () => {
  it('accepts an SVG file within the size limit', () => {
    expect(checkCustomIconFile({ name: 'stamp.svg', type: 'image/svg+xml', size: 1200 })).toEqual({ ok: true });
  });

  it('rejects a non-SVG file', () => {
    const result = checkCustomIconFile({ name: 'logo.png', type: 'image/png', size: 900 });
    expect(result.ok).toBe(false);
  });

  it('rejects a file larger than 20 KB', () => {
    const result = checkCustomIconFile({ name: 'big.svg', type: 'image/svg+xml', size: MAX_CUSTOM_ICON_BYTES + 1 });
    expect(result.ok).toBe(false);
  });
});

describe('checkCustomIconSvg (R3.5a, R3.5b)', () => {
  it('accepts a plain SVG', () => {
    expect(checkCustomIconSvg(SMALL_SVG)).toEqual({ ok: true });
  });

  it('accepts an SVG with an XML prolog and a comment', () => {
    const svg = `<?xml version="1.0"?><!-- icon --><svg viewBox="0 0 1 1"><rect width="1" height="1"/></svg>`;
    expect(checkCustomIconSvg(svg)).toEqual({ ok: true });
  });

  it('rejects text whose root element is not svg', () => {
    expect(checkCustomIconSvg('<html><body>hi</body></html>').ok).toBe(false);
    expect(checkCustomIconSvg('just text').ok).toBe(false);
  });

  it('rejects SVG text over 20 KB, measured in bytes', () => {
    const padding = 'x'.repeat(MAX_CUSTOM_ICON_BYTES);
    const svg = `<svg viewBox="0 0 1 1"><desc>${padding}</desc></svg>`;
    expect(checkCustomIconSvg(svg).ok).toBe(false);
  });

  it('rejects scripts and event handler attributes', () => {
    expect(checkCustomIconSvg('<svg><script>alert(1)</script></svg>').ok).toBe(false);
    expect(checkCustomIconSvg('<svg onload="alert(1)"><rect/></svg>').ok).toBe(false);
  });
});

describe('svgToMaskUrl (R3.5b)', () => {
  it('wraps the SVG in a data URL for mask-image and adds the SVG namespace when missing', () => {
    const url = svgToMaskUrl('<svg viewBox="0 0 1 1"></svg>');
    expect(url.startsWith('url("data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(decodeURIComponent(url)).toContain('xmlns="http://www.w3.org/2000/svg"');
  });
});

describe('createCustomIconId', () => {
  it('derives a safe id from the file name and keeps ids unique', () => {
    expect(createCustomIconId('My Stamp.svg', [])).toBe('my-stamp');
    expect(createCustomIconId('My Stamp.svg', ['my-stamp'])).toBe('my-stamp-2');
  });
});

describe('shared library parsing', () => {
  it('drops stored entries that fail the SVG checks', () => {
    const library = parseCustomIconLibrary({
      good: { id: 'good', name: 'Good', svg: SMALL_SVG },
      bad: { id: 'bad', name: 'Bad', svg: '<script></script>' },
      wrongId: { id: 'bad id', name: 'Spaces', svg: SMALL_SVG },
    });
    expect(Object.keys(library)).toEqual(['good']);
  });
});

describe('palette document export and import (OQ-10)', () => {
  const library: CustomIconLibrary = {
    stamp: { id: 'stamp', name: 'Stamp', svg: SMALL_SVG },
    unused: { id: 'unused', name: 'Unused', svg: SMALL_SVG },
  };

  function paletteWithStamp() {
    return addElementToFolder(createDefaultPalette(), 'actions', {
      id: 'approve',
      label: 'Approve',
      bpmnType: 'bpmn:ServiceTask',
      icon: 'custom:stamp',
    });
  }

  it('embeds only the custom icons the palette references', () => {
    const doc = buildPaletteDocument(paletteWithStamp(), library);
    expect(Object.keys(doc.customIcons ?? {})).toEqual(['stamp']);
    expect(doc.customIcons?.stamp).toEqual({ name: 'Stamp', svg: SMALL_SVG });
    expect(validatePaletteConfig(doc).ok).toBe(true);
  });

  it('omits customIcons when no custom icon is used', () => {
    const doc = buildPaletteDocument(createDefaultPalette(), library);
    expect(doc.customIcons).toBeUndefined();
  });

  it('importing a document with an embedded icon accepts the reference and yields the icon to add', () => {
    const text = JSON.stringify(buildPaletteDocument(paletteWithStamp(), library));
    const result = parsePaletteJson(text, { customIconIds: new Set() });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { config, icons } = splitEmbeddedIcons(result.config);
    expect(config.customIcons).toBeUndefined();
    expect(icons).toEqual([{ id: 'stamp', name: 'Stamp', svg: SMALL_SVG }]);

    const merged = mergeMissingIcons({}, icons);
    expect(Object.keys(merged)).toEqual(['stamp']);
  });

  it('keeps an existing library icon when an imported one has the same id', () => {
    const existing: CustomIconLibrary = { stamp: { id: 'stamp', name: 'Mine', svg: SMALL_SVG } };
    const merged = mergeMissingIcons(existing, [{ id: 'stamp', name: 'Theirs', svg: SMALL_SVG }]);
    expect(merged.stamp.name).toBe('Mine');
  });

  it('rejects an embedded icon whose SVG contains a script', () => {
    const doc = {
      ...buildPaletteDocument(paletteWithStamp(), library),
      customIcons: { stamp: { name: 'Stamp', svg: '<svg><script>alert(1)</script></svg>' } },
    };
    const result = validatePaletteConfig(doc);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.map((e) => e.path)).toContain('customIcons.stamp.svg');
  });

  it('reports a reference to an icon that is neither embedded nor in the library (R3.5e)', () => {
    const result = validatePaletteConfig(paletteWithStamp(), { customIconIds: new Set() });
    expect(result.ok).toBe(false);
  });
});
