import { describe, expect, it } from 'vitest';
import { resolveEditorUi } from '../uiConfig';

describe('resolveEditorUi', () => {
  it('shows every control by default', () => {
    const ui = resolveEditorUi();
    expect(Object.values(ui.palette).every(Boolean)).toBe(true);
    expect(Object.values(ui.toolbar).every(Boolean)).toBe(true);
  });

  it('hides only the controls set to false', () => {
    const ui = resolveEditorUi({
      palette: { importPalette: false },
      toolbar: { exportDiagram: false, theme: false },
    });
    expect(ui.palette.importPalette).toBe(false);
    expect(ui.palette.addElement).toBe(true);
    expect(ui.toolbar.exportDiagram).toBe(false);
    expect(ui.toolbar.theme).toBe(false);
    expect(ui.toolbar.importDiagram).toBe(true);
  });

  it('hides every toolbar control with the toolbar and leaves the palette alone', () => {
    const ui = resolveEditorUi({ toolbar: { visible: false, theme: true } });
    expect(Object.values(ui.toolbar).some(Boolean)).toBe(false);
    expect(Object.values(ui.palette).every(Boolean)).toBe(true);
  });
});
