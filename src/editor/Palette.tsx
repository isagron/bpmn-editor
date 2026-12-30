import { useMemo, useState, type DragEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  FileDown,
  FileUp,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { getNodeDescriptor } from '@/model';
import {
  flattenPaletteElements,
  toSoftCssColor,
  type PaletteValidationError,
  type ResolvedPaletteElement,
  type ResolvedPaletteFolder,
  type ResolvedPaletteNode,
} from '@/palette';
import { IconGlyph } from './icons/IconGlyph';
import { cn } from '@/lib/utils';
import type { CustomIconLibrary } from '@/palette';
import { ActionMenu } from './ActionMenu';
import { filterPaletteNodes } from './connectedElement';
import type { ResolvedEditorAction } from './hostActions';

const NO_ACTIONS: ResolvedEditorAction[] = [];

interface PaletteProps {
  /** Resolved palette tree (root categories), already color-inherited. */
  categories: ResolvedPaletteFolder[];
  /** Shared custom icon library, used to render `custom:` icon references. */
  library: CustomIconLibrary;
  onAddNode: (element: ResolvedPaletteElement) => void;
  /** Opens the Add element dialog for the folder with this id (Story 2). */
  onOpenAddElement: (folderId: string) => void;
  onOpenAddCategory: () => void;
  onRemoveElement: (elementId: string) => void;
  onImportPalette: () => void;
  onExportPalette: () => void;
  showAddElement?: boolean;
  showImportPalette?: boolean;
  showExportPalette?: boolean;
  showAddCategory?: boolean;
  /** Host actions in the header menu. */
  actions?: ResolvedEditorAction[];
  /** Host actions in the menu of every folder. */
  categoryActions?: ResolvedEditorAction[];
  onAction?: (action: ResolvedEditorAction, folder?: ResolvedPaletteFolder) => void;
  /** True after palette edits that have not been exported yet. */
  paletteDirty: boolean;
  /** Errors from the last palette import, shown until dismissed (AC3.2). */
  errors: PaletteValidationError[];
  onDismissErrors: () => void;
}

export function IconTile({
  icon,
  color,
  library,
  size = 'md',
}: {
  icon: string;
  color: string;
  library: CustomIconLibrary;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-lg',
        size === 'md' ? 'h-8 w-8' : 'h-5 w-5 rounded-md',
      )}
      style={{ backgroundColor: toSoftCssColor(color), color }}
    >
      <IconGlyph icon={icon} color={color} library={library} className={size === 'md' ? 'h-4 w-4' : 'h-3 w-3'} />
    </div>
  );
}

export function Palette({
  categories,
  library,
  onAddNode,
  onOpenAddElement,
  onOpenAddCategory,
  onRemoveElement,
  onImportPalette,
  onExportPalette,
  showAddElement = true,
  showImportPalette = true,
  showExportPalette = true,
  showAddCategory = true,
  actions = NO_ACTIONS,
  categoryActions = NO_ACTIONS,
  onAction,
  paletteDirty,
  errors,
  onDismissErrors,
}: PaletteProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState('');
  const [closedFolders, setClosedFolders] = useState<Set<string>>(() => new Set());

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => filterPaletteNodes(categories, q), [categories, q]);
  const allElements = useMemo(() => flattenPaletteElements(categories), [categories]);

  const toggleFolder = (id: string) => {
    setClosedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const onDragStartNode = (event: DragEvent<HTMLDivElement>, element: ResolvedPaletteElement) => {
    event.dataTransfer.setData('application/bpmn-node-type', element.nodeType);
    if (element.defaultName) {
      event.dataTransfer.setData('application/bpmn-node-name', element.defaultName);
    }
    event.dataTransfer.setData('application/bpmn-node-color', element.color);
    if (element.hostRef) {
      event.dataTransfer.setData('application/bpmn-host-ref', element.hostRef);
    }
    if (element.gatewayMode) {
      event.dataTransfer.setData('application/bpmn-gateway-mode', element.gatewayMode);
    }
    event.dataTransfer.effectAllowed = 'move';
  };

  const errorBox = errors.length > 0 && (
    <div className="mx-3 mb-2.5 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-2.5 text-[11px] text-[var(--danger)]">
      <div className="mb-1 flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-semibold">
          <AlertTriangle className="h-3 w-3" />
          Palette has {errors.length} error{errors.length === 1 ? '' : 's'}
        </span>
        <button type="button" onClick={onDismissErrors} className="cursor-pointer font-medium underline">
          Dismiss
        </button>
      </div>
      <ul className="max-h-32 space-y-0.5 overflow-y-auto">
        {errors.map((error, index) => (
          <li key={`${error.path}-${index}`}>
            <span className="font-mono">{error.path || 'document'}</span>: {error.message}
          </li>
        ))}
      </ul>
    </div>
  );

  if (collapsed) {
    return (
      <aside className="flex w-12 shrink-0 flex-col items-center border-r border-[var(--border)] bg-[var(--surface)] py-2.5">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand palette"
          className="mb-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>

        <div className="flex flex-col gap-1.5">
          {allElements.map((element) => (
            <div
              key={element.id}
              draggable
              onDragStart={(e) => onDragStartNode(e, element)}
              onDoubleClick={() => onAddNode(element)}
              title={`Drag or double-click to add ${element.label}`}
              className="flex h-8 w-8 cursor-grab items-center justify-center rounded-lg transition-transform hover:scale-105 active:cursor-grabbing"
              style={{ backgroundColor: toSoftCssColor(element.color), color: element.color }}
            >
              <IconGlyph icon={element.icon} color={element.color} library={library} />
            </div>
          ))}
        </div>
      </aside>
    );
  }

  const renderElement = (element: ResolvedPaletteElement) => {
    const descriptor = getNodeDescriptor(element.nodeType);
    return (
      <div
        key={element.id}
        draggable
        onDragStart={(e) => onDragStartNode(e, element)}
        onDoubleClick={() => onAddNode(element)}
        title={`Drag or double-click to add ${element.label}`}
        className="group relative flex cursor-grab items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-2xs transition-all hover:border-[var(--border-hover)] hover:bg-[var(--surface-subtle)]/60 hover:shadow-xs active:cursor-grabbing"
      >
        <IconTile icon={element.icon} color={element.color} library={library} />
        <div className="min-w-0 flex-1 pr-4">
          <div className="truncate text-xs font-medium text-[var(--text-primary)]">{element.label}</div>
          <div className="mt-0.5 truncate text-[11px] leading-snug text-[var(--text-secondary)]">
            {descriptor.label}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemoveElement(element.id);
          }}
          title={`Remove ${element.label}`}
          className="absolute top-2 right-2 flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--surface-subtle)] hover:text-[var(--danger)] group-hover:opacity-100"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  };

  const renderNodes = (nodes: ResolvedPaletteNode[], depth: number): ReactNode =>
    nodes.map((node) => {
      if (node.kind === 'element') return renderElement(node);
      const isOpen = q.length > 0 || !closedFolders.has(node.id);
      return (
        <div key={node.id} className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => toggleFolder(node.id)}
              className="flex min-w-0 cursor-pointer items-center gap-1.5 rounded-md py-0.5 text-left transition-colors hover:text-[var(--text-primary)]"
              style={{ paddingLeft: depth > 0 ? depth * 4 : 0 }}
            >
              {isOpen ? (
                <ChevronDown className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
              ) : (
                <ChevronRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
              )}
              <IconTile icon={node.icon ?? 'Folder'} color={node.color} library={library} size="sm" />
              <span className="truncate text-[10px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                {node.label}
              </span>
            </button>
            <div className="flex shrink-0 items-center gap-0.5">
              {showAddElement && (
                <button
                  type="button"
                  onClick={() => onOpenAddElement(node.id)}
                  title={`Add element to ${node.label}`}
                  className="flex h-5 shrink-0 cursor-pointer items-center gap-0.5 rounded-md px-1.5 text-[10px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]"
                >
                  <Plus className="h-3 w-3" />
                  Add
                </button>
              )}
              <ActionMenu
                title={`Actions for ${node.label}`}
                actions={categoryActions}
                library={library}
                onSelect={(action) => onAction?.(action, node)}
                className="h-5 w-5"
              />
            </div>
          </div>

          {isOpen && (
            <div className="space-y-1.5">
              {node.children.length === 0 ? (
                <div className="px-2 pb-1 text-[11px] text-[var(--text-muted)]">No elements yet.</div>
              ) : (
                renderNodes(node.children, depth + 1)
              )}
            </div>
          )}
        </div>
      );
    });

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center justify-between px-3.5 pt-3 pb-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">Nodes</span>
        <div className="flex items-center gap-0.5">
          {showImportPalette && (
            <button
              type="button"
              onClick={onImportPalette}
              title="Import palette JSON"
              aria-label="Import palette JSON"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <FileUp className="h-3.5 w-3.5" />
            </button>
          )}
          {showExportPalette && (
            <button
              type="button"
              onClick={onExportPalette}
              title={paletteDirty ? 'Export palette JSON (unsaved changes)' : 'Export palette JSON'}
              aria-label="Export palette JSON"
              className="relative flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <FileDown className="h-3.5 w-3.5" />
              {paletteDirty && (
                <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              )}
            </button>
          )}
          <ActionMenu
            title="Palette actions"
            actions={actions}
            library={library}
            onSelect={(action) => onAction?.(action)}
          />
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse palette"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="px-3 pb-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search nodes..."
            className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] pr-2.5 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
          />
        </div>
      </div>

      {errorBox}

      <div className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {visible.length === 0 ? (
          <div className="px-1 text-xs text-[var(--text-muted)]">No nodes match "{query.trim()}".</div>
        ) : (
          renderNodes(visible, 0)
        )}

        {!q && showAddCategory && (
          <button
            type="button"
            onClick={onOpenAddCategory}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-hover)] py-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <Plus className="h-3.5 w-3.5" />
            New category
          </button>
        )}
      </div>
    </aside>
  );
}
