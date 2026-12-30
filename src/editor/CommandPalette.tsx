import { useEffect, useRef, useMemo, useState } from 'react';
import { useEditorKeyDown } from './keyboardScope';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, Moon, Plus, Search, Sun, type LucideIcon } from 'lucide-react';
import { getNodeDescriptor } from '@/model';
import { toSoftCssColor, type CustomIconLibrary, type ResolvedPaletteElement } from '@/palette';
import { IconGlyph } from './icons/IconGlyph';

interface CommandPaletteProps {
  open: boolean;
  darkMode: boolean;
  /** Every element in the palette, in tree order. */
  elements: ResolvedPaletteElement[];
  library: CustomIconLibrary;
  onClose: () => void;
  onAddNode: (element: ResolvedPaletteElement) => void;
  onOpenCreateAction: () => void;
  onFitView: () => void;
  onToggleDarkMode: () => void;
  showAddNode?: boolean;
  showAddElement?: boolean;
  showTheme?: boolean;
}

export function CommandPalette({
  open,
  darkMode,
  elements,
  library,
  onClose,
  onAddNode,
  onOpenCreateAction,
  onFitView,
  onToggleDarkMode,
  showAddNode = true,
  showAddElement = true,
  showTheme = true,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const commands = useMemo(() => {
    const elementEntries = (showAddNode ? elements : []).map((element) => ({
      id: `element-${element.id}`,
      label: `Add ${element.label}`,
      description: `${getNodeDescriptor(element.nodeType).label} from the palette`,
      colorVar: element.color,
      softVar: toSoftCssColor(element.color),
      Icon: undefined as LucideIcon | undefined,
      iconNode: <IconGlyph icon={element.icon} color={element.color} library={library} />,
      run: () => {
        onClose();
        onAddNode(element);
      },
    }));

    const utilityEntries = [
      ...(showAddElement
        ? [{
            id: 'create-action',
            label: 'New Action in palette...',
            description: 'Add a reusable action to the Actions folder',
            colorVar: 'var(--accent)',
            softVar: 'var(--accent-soft)',
            Icon: Plus,
            run: () => {
              onClose();
              onOpenCreateAction();
            },
          }]
        : []),
      {
        id: 'fit-view',
        label: 'Fit canvas to view',
        description: 'Center and zoom to show all nodes',
        colorVar: 'var(--text-secondary)',
        softVar: 'var(--surface-subtle)',
        Icon: Maximize2,
        run: () => {
          onFitView();
          onClose();
        },
      },
      ...(showTheme
        ? [{
            id: 'toggle-theme',
            label: darkMode ? 'Switch to Light mode' : 'Switch to Dark mode',
            description: 'Toggle color theme',
            colorVar: 'var(--text-secondary)',
            softVar: 'var(--surface-subtle)',
            Icon: darkMode ? Sun : Moon,
            run: () => {
              onToggleDarkMode();
              onClose();
            },
          }]
        : []),
    ];

    const all = [...elementEntries, ...utilityEntries];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q),
    );
  }, [
    elements,
    library,
    query,
    darkMode,
    onAddNode,
    onOpenCreateAction,
    onFitView,
    onToggleDarkMode,
    onClose,
    showAddNode,
    showAddElement,
    showTheme,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const overlayRef = useRef<HTMLDivElement>(null);
  useEditorKeyDown(overlayRef, open, (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (commands.length ? (i + 1) % commands.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        commands.length ? (i - 1 + commands.length) % commands.length : 0,
      );
    } else if (e.key === 'Enter' && commands[activeIndex]) {
      e.preventDefault();
      commands[activeIndex].run();
    }
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          ref={overlayRef}
          onClick={onClose}
          className="absolute inset-0 z-50 flex items-start justify-center bg-black/40 pt-[14cqh] backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-3.5 py-2.5">
              <Search className="h-4 w-4 text-[var(--text-muted)]" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a node or command..."
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />
              <kbd className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-1.5">
              {commands.map((command, index) => {
                const Icon = command.Icon;
                const active = index === activeIndex;
                const iconNode = 'iconNode' in command ? command.iconNode : undefined;
                return (
                  <button
                    key={command.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={command.run}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      active ? 'bg-[var(--surface-subtle)]' : ''
                    }`}
                  >
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: command.softVar,
                        color: command.colorVar,
                      }}
                    >
                      {iconNode ?? (Icon && <Icon className="h-4 w-4" />)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        {command.label}
                      </div>
                      <div className="truncate text-[11px] text-[var(--text-secondary)]">
                        {command.description}
                      </div>
                    </div>
                  </button>
                );
              })}

              {commands.length === 0 && (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No results found
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
