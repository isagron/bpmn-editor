/** Which editor controls the user can see. Hidden controls keep working through the handle. */
export interface EditorUiConfig {
  palette?: {
    /** The Add button on each palette folder. */
    addElement?: boolean;
    importPalette?: boolean;
    exportPalette?: boolean;
    addCategory?: boolean;
  };
  toolbar?: {
    /**
     * The whole menu bar, including the workflow name. `false` also hides every control
     * below, with their panels and command-palette entries.
     */
    visible?: boolean;
    /** The "Add node..." button and the matching command-palette entries. */
    addNode?: boolean;
    importDiagram?: boolean;
    exportDiagram?: boolean;
    validate?: boolean;
    /** The Events button and its panel. */
    eventLog?: boolean;
    theme?: boolean;
  };
}

export interface ResolvedEditorUi {
  palette: Required<NonNullable<EditorUiConfig['palette']>>;
  toolbar: Required<NonNullable<EditorUiConfig['toolbar']>>;
}

export const DEFAULT_EDITOR_UI: ResolvedEditorUi = {
  palette: {
    addElement: true,
    importPalette: true,
    exportPalette: true,
    addCategory: true,
  },
  toolbar: {
    visible: true,
    addNode: true,
    importDiagram: true,
    exportDiagram: true,
    validate: true,
    eventLog: true,
    theme: true,
  },
};

export function resolveEditorUi(ui?: EditorUiConfig): ResolvedEditorUi {
  const toolbar = { ...DEFAULT_EDITOR_UI.toolbar, ...ui?.toolbar };
  if (!toolbar.visible) {
    for (const key of Object.keys(toolbar) as (keyof typeof toolbar)[]) toolbar[key] = false;
  }
  return {
    palette: { ...DEFAULT_EDITOR_UI.palette, ...ui?.palette },
    toolbar,
  };
}
