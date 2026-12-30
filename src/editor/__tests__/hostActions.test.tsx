import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  countFittingActions,
  resolveEditorActions,
  toActionDetail,
  type EditorActions,
  type ResolvedEditorAction,
} from '../hostActions';
import { ActionIcon } from '../icons/ActionIcon';
import { Palette } from '../Palette';
import { Toolbar } from '../Toolbar';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
const noop = () => {};

afterEach(() => vi.restoreAllMocks());

describe('resolveEditorActions', () => {
  it('has no actions by default', () => {
    expect(resolveEditorActions()).toEqual({ palette: [], category: [], toolbar: [] });
  });

  it('needs only a label and uses it as the id', () => {
    const resolved = resolveEditorActions({
      palette: [{ label: 'Refresh' }],
      category: [{ id: 'rename', label: 'Rename', icon: 'Pencil' }],
      toolbar: [{ label: 'Deploy', icon: 'Send' }, { label: 'Logo', icon: svg }, { label: 'C', icon: 'custom:logo' }],
    });
    expect(resolved.palette).toEqual([{ id: 'Refresh', label: 'Refresh' }]);
    expect(resolved.category).toEqual([{ id: 'rename', label: 'Rename', icon: 'Pencil' }]);
    expect(resolved.toolbar.map((a) => a.icon)).toEqual(['Send', svg, 'custom:logo']);
  });

  it('skips actions without a label and repeated ids', () => {
    vi.spyOn(console, 'warn').mockImplementation(noop);
    const input = { toolbar: [{ icon: 'Save' }, { label: ' ' }, null, { label: 'A' }, { label: 'A' }] };
    expect(resolveEditorActions(input as unknown as EditorActions).toolbar).toEqual([{ id: 'A', label: 'A' }]);
  });

  it('keeps the action when its icon is unsupported', () => {
    vi.spyOn(console, 'warn').mockImplementation(noop);
    const resolved = resolveEditorActions({
      toolbar: [{ label: 'A', icon: 'Nope' }, { label: 'B', icon: '<svg><script>x()</script></svg>' }],
    });
    expect(resolved.toolbar).toEqual([{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }]);
  });
});

describe('toActionDetail', () => {
  const action = { id: 'rename', label: 'Rename', icon: 'Pencil' };

  it('names the action and its menu', () => {
    expect(toActionDetail('toolbar', action)).toEqual({ actionId: 'rename', label: 'Rename', menu: 'toolbar' });
  });

  it('adds the category for category actions', () => {
    expect(toActionDetail('category', action, { id: 'flow', label: 'Flow' })).toEqual({
      actionId: 'rename', label: 'Rename', menu: 'category', categoryId: 'flow', categoryLabel: 'Flow',
    });
  });
});

describe('countFittingActions', () => {
  it('shows every action that fits', () => {
    expect(countFittingActions([50, 50], 100, 0, 20)).toBe(2);
  });

  it('keeps room for the overflow button', () => {
    expect(countFittingActions([50, 50, 50], 110, 0, 20)).toBe(1);
    expect(countFittingActions([50], 10, 0, 20)).toBe(0);
  });
});

describe('rendering host actions', () => {
  const actions: ResolvedEditorAction[] = [{ id: 'deploy', label: 'Deploy', icon: 'Rocket' }];

  const palette = (props: { actions?: ResolvedEditorAction[]; categoryActions?: ResolvedEditorAction[] }) =>
    renderToStaticMarkup(
      <Palette
        categories={[
          { kind: 'folder', id: 'flow', label: 'Flow', color: '#000', children: [
            { kind: 'folder', id: 'inner', label: 'Inner', color: '#000', children: [] },
          ] },
        ]}
        library={{}}
        onAddNode={noop}
        onOpenAddElement={noop}
        onOpenAddCategory={noop}
        onRemoveElement={noop}
        onImportPalette={noop}
        onExportPalette={noop}
        showAddElement={false}
        paletteDirty={false}
        errors={[]}
        onDismissErrors={noop}
        {...props}
      />,
    );

  it('adds no menus without actions', () => {
    expect(palette({})).not.toContain('aria-haspopup');
  });

  it('adds a palette menu and one menu per category', () => {
    const html = palette({ actions, categoryActions: actions });
    expect(html).toContain('aria-label="Palette actions"');
    expect(html).toContain('aria-label="Actions for Flow"');
    expect(html).toContain('aria-label="Actions for Inner"');
  });

  it('shows toolbar actions as buttons', () => {
    const html = renderToStaticMarkup(
      <Toolbar
        processName="Flow" darkMode={false} onRenameProcess={noop} onNew={noop} onImportXml={noop}
        onExportXml={noop} onOpenCommandPalette={noop} onToggleDarkMode={noop} violationCount={0}
        validationOpen={false} onToggleValidation={noop} eventLogOpen={false} eventLogCount={0}
        onToggleEventLog={noop} actions={actions}
      />,
    );
    expect(html).toContain('title="Deploy"');
  });

  it('renders icons only when given', () => {
    expect(renderToStaticMarkup(<ActionIcon library={{}} />)).toBe('');
    expect(renderToStaticMarkup(<ActionIcon icon="Save" library={{}} />)).toContain('<svg');
    expect(renderToStaticMarkup(<ActionIcon icon="Send" library={{}} />)).toContain('<svg');
    expect(renderToStaticMarkup(<ActionIcon icon={svg} library={{}} />)).toContain('mask-image');
    const library = { logo: { id: 'logo', name: 'Logo', svg } };
    expect(renderToStaticMarkup(<ActionIcon icon="custom:logo" library={library} />)).toContain('mask-image');
  });
});
