import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { getNodeDescriptor } from '@/model';
import {
  flattenPaletteElements,
  type CustomIconLibrary,
  type ResolvedPaletteElement,
  type ResolvedPaletteFolder,
  type ResolvedPaletteNode,
} from '@/palette';
import { filterPaletteNodes } from './connectedElement';
import { IconTile } from './Palette';

interface AddConnectedElementMenuProps {
  /** The button the menu opens beside. */
  anchor: HTMLElement;
  categories: ResolvedPaletteFolder[];
  library: CustomIconLibrary;
  onSelect: (element: ResolvedPaletteElement) => void;
  onClose: () => void;
}

const GAP = 18;
const MARGIN = 8;
const MAX_HEIGHT = 380;

/** Menu of palette elements, grouped by category, for adding a connected element. */
export function AddConnectedElementMenu({ anchor, categories, library, onSelect, onClose }: AddConnectedElementMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [openFolders, setOpenFolders] = useState<Set<string>>(
    () => new Set(categories.length === 1 ? [categories[0].id] : []),
  );
  const [position, setPosition] = useState<{ left: number; top: number; maxHeight: number } | null>(null);

  const searching = query.trim().length > 0;
  const visible = useMemo(() => filterPaletteNodes(categories, query), [categories, query]);

  // Placed once, with room reserved for expanding categories, so the menu does not jump.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    const root = menu?.offsetParent as HTMLElement | null;
    if (!menu || !root) return;
    const frame = root.getBoundingClientRect();
    const at = anchor.getBoundingClientRect();
    const width = menu.offsetWidth;
    const maxHeight = Math.max(120, Math.min(MAX_HEIGHT, frame.height - 2 * MARGIN));
    const centerX = at.left + at.width / 2 - frame.left;
    const centerY = at.top + at.height / 2 - frame.top;
    let left = centerX + GAP;
    if (left + width > frame.width - MARGIN) left = centerX - GAP - width;
    left = Math.max(MARGIN, Math.min(left, frame.width - width - MARGIN));
    const top = Math.max(MARGIN, Math.min(centerY - 20, frame.height - maxHeight - MARGIN));
    setPosition({ left, top, maxHeight });
  }, [anchor]);

  const placed = position !== null;
  useEffect(() => {
    if (placed) (inputRef.current ?? menuRef.current)?.focus({ preventScroll: true });
  }, [placed]);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      // The anchor toggles the menu itself.
      if (target instanceof Node && (menuRef.current?.contains(target) || anchor.contains(target))) return;
      closeRef.current();
    };
    const onWheel = (event: WheelEvent) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      closeRef.current();
    };
    const onResize = () => closeRef.current();
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('wheel', onWheel, { capture: true, passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('resize', onResize);
    };
  }, [anchor]);

  const dismiss = () => {
    onClose();
    anchor.focus({ preventScroll: true });
  };

  const setFolder = (id: string, open: boolean) =>
    setOpenFolders((prev) => {
      const next = new Set(prev);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
      return;
    }
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[data-menu-item]') ?? []);
    const current = document.activeElement as HTMLElement | null;
    const index = items.indexOf(current as HTMLButtonElement);
    const inInput = current === inputRef.current;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = index + (event.key === 'ArrowDown' ? 1 : -1);
      if (next < 0) inputRef.current?.focus();
      else items[Math.min(next, items.length - 1)]?.focus();
      return;
    }
    if (inInput) {
      if (event.key === 'Enter' && searching) {
        event.preventDefault();
        const first = flattenPaletteElements(visible)[0];
        if (first) onSelect(first);
      }
      return;
    }
    const folderId = current?.dataset.folder;
    if (folderId && !searching && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault();
      setFolder(folderId, event.key === 'ArrowRight');
    }
  };

  const renderNodes = (nodes: ResolvedPaletteNode[], depth: number): ReactNode =>
    nodes.map((node) => {
      const indent = { paddingLeft: 8 + depth * 12 };
      if (node.kind === 'element') {
        const typeLabel = getNodeDescriptor(node.nodeType).label;
        return (
          <button
            key={node.id}
            type="button"
            data-menu-item
            onClick={() => onSelect(node)}
            style={indent}
            className="flex w-full cursor-pointer items-center gap-2 rounded-md py-1.5 pr-2 text-left outline-none hover:bg-[var(--surface-hover)] focus-visible:bg-[var(--surface-hover)]"
          >
            <IconTile icon={node.icon} color={node.color} library={library} size="sm" />
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--text-primary)]">{node.label}</span>
            {typeLabel.toLowerCase() !== node.label.toLowerCase() && (
              <span className="max-w-[45%] shrink-0 truncate text-[10px] text-[var(--text-muted)]">{typeLabel}</span>
            )}
          </button>
        );
      }
      const isOpen = searching || openFolders.has(node.id);
      const Chevron = isOpen ? ChevronDown : ChevronRight;
      return (
        <div key={node.id}>
          <button
            type="button"
            data-menu-item
            data-folder={node.id}
            aria-expanded={isOpen}
            onClick={() => setFolder(node.id, !isOpen)}
            style={indent}
            className="flex w-full cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-2 text-left outline-none hover:bg-[var(--surface-hover)] focus-visible:bg-[var(--surface-hover)]"
          >
            <Chevron className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
            <IconTile icon={node.icon ?? 'Folder'} color={node.color} library={library} size="sm" />
            <span className="truncate text-[10px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
              {node.label}
            </span>
          </button>
          {isOpen && renderNodes(node.children, depth + 1)}
        </div>
      );
    });

  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-label="Add connected element"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      style={{
        left: position?.left ?? 0,
        top: position?.top ?? 0,
        maxHeight: position?.maxHeight ?? MAX_HEIGHT,
        visibility: placed ? 'visible' : 'hidden',
      }}
      className="nokey absolute z-40 flex w-64 max-w-[calc(100%-16px)] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl outline-none"
    >
      {categories.length > 0 && (
        <div className="relative shrink-0 border-b border-[var(--border)]">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search elements..."
            aria-label="Search elements"
            className="h-9 w-full bg-transparent pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </div>
      )}
      <div className="min-h-0 overflow-y-auto p-1">
        {visible.length > 0 ? (
          renderNodes(visible, 0)
        ) : (
          <div className="px-2 py-3 text-xs text-[var(--text-muted)]">
            {searching ? `No elements match "${query.trim()}".` : 'No elements available to connect.'}
          </div>
        )}
      </div>
    </div>
  );
}
