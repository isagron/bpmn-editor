import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Command,
  Download,
  FilePlus2,
  ListTree,
  Moon,
  ShieldCheck,
  Sun,
  Upload,
  Workflow,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { CustomIconLibrary } from '@/palette';
import { ActionMenu } from './ActionMenu';
import { countFittingActions, type ResolvedEditorAction } from './hostActions';
import { ActionIcon } from './icons/ActionIcon';

const CONTROL_GAP = 6;
const MORE_BUTTON_WIDTH = 28;
/** Space kept for the workflow name before host actions move into the overflow menu. */
const TITLE_RESERVE = 200;

function ActionButton({
  action,
  library,
  onClick,
}: {
  action: ResolvedEditorAction;
  library: CustomIconLibrary;
  onClick?: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      data-host-action=""
      onClick={onClick}
      title={action.label}
      className="max-w-48 shrink-0"
    >
      <ActionIcon icon={action.icon} library={library} />
      <span className="truncate">{action.label}</span>
    </Button>
  );
}

interface ToolbarProps {
  processName: string;
  darkMode: boolean;
  onRenameProcess: (name: string) => void;
  onNew: () => void;
  onImportXml: (xml: string) => void;
  onExportXml: () => void;
  onOpenCommandPalette: () => void;
  onToggleDarkMode: () => void;
  violationCount: number;
  validationOpen: boolean;
  onToggleValidation: () => void;
  eventLogOpen: boolean;
  eventLogCount: number;
  onToggleEventLog: () => void;
  showAddNode?: boolean;
  showImport?: boolean;
  showExport?: boolean;
  showValidate?: boolean;
  showEventLog?: boolean;
  showTheme?: boolean;
  /** Buttons added by the host. */
  actions?: ResolvedEditorAction[];
  library?: CustomIconLibrary;
  onAction?: (action: ResolvedEditorAction) => void;
}

export function Toolbar({
  processName,
  darkMode,
  onRenameProcess,
  onNew,
  onImportXml,
  onExportXml,
  onOpenCommandPalette,
  onToggleDarkMode,
  violationCount,
  validationOpen,
  onToggleValidation,
  eventLogOpen,
  eventLogCount,
  onToggleEventLog,
  showAddNode = true,
  showImport = true,
  showExport = true,
  showValidate = true,
  showEventLog = true,
  showTheme = true,
  actions = [],
  library = {},
  onAction,
}: ToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(processName);
  const hasActions = actions.length > 0;
  const headerRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [fitCount, setFitCount] = useState(actions.length);
  const shownActions = Math.min(fitCount, actions.length);

  useLayoutEffect(() => {
    const header = headerRef.current;
    const title = titleRef.current;
    const controls = controlsRef.current;
    const measure = measureRef.current;
    if (!hasActions || !header || !title || !controls || !measure) return;

    const update = () => {
      const style = getComputedStyle(header);
      const available =
        header.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        (parseFloat(style.columnGap) || 0);
      const name = title.lastElementChild as HTMLElement | null;
      const clipped = name ? Math.max(0, name.scrollWidth - name.clientWidth) : 0;
      let used = Math.min(TITLE_RESERVE, title.offsetWidth + clipped);
      for (const child of Array.from(controls.children) as HTMLElement[]) {
        if (child === measure || child.hasAttribute('data-host-action') || child.hasAttribute('aria-haspopup')) continue;
        if (child.offsetWidth > 0) used += child.offsetWidth + CONTROL_GAP;
      }
      const widths = Array.from(measure.children).map((child) => (child as HTMLElement).offsetWidth);
      setFitCount(countFittingActions(widths, available - used, CONTROL_GAP, MORE_BUTTON_WIDTH));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    observer.observe(controls);
    return () => observer.disconnect();
  }, [hasActions, actions, library, processName, editing, violationCount, eventLogCount,
    showAddNode, showImport, showExport, showValidate, showEventLog, showTheme]);

  useEffect(() => {
    setDraftName(processName);
  }, [processName]);

  const commitName = () => {
    setEditing(false);
    const next = draftName.trim();
    if (next !== processName) {
      onRenameProcess(next || 'Untitled Workflow');
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportXml(text);
    event.target.value = '';
  };

  return (
    <header
      ref={headerRef}
      className={cn(
        'flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-3.5',
        hasActions && 'relative gap-3',
      )}
    >
      <div ref={titleRef} className={cn('flex items-center gap-2.5', hasActions && 'min-w-28')}>
        <div
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
          style={{
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--accent)',
          }}
        >
          <Workflow className="h-4 w-4" />
        </div>

        {editing ? (
          <input
            autoFocus
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName();
              if (e.key === 'Escape') {
                setDraftName(processName);
                setEditing(false);
              }
            }}
            className="h-7 w-56 rounded-md border border-[var(--accent)] bg-[var(--surface-subtle)] px-2 text-[13px] font-medium text-[var(--text-primary)] outline-none ring-2 ring-[var(--accent)]/20"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Click to rename workflow"
            className={cn(
              'cursor-text rounded-md px-2 py-1 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]',
              hasActions && 'truncate',
            )}
          >
            {processName || 'Untitled Workflow'}
          </button>
        )}
      </div>

      <div ref={controlsRef} className={cn('flex items-center gap-1.5', hasActions && 'shrink-0')}>
        {showAddNode && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="mr-1 hidden h-8 cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] @[40rem]:flex"
          >
            <span>Add node...</span>
            <kbd className="flex items-center gap-0.5 rounded bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] shadow-2xs ring-1 ring-[var(--border)]">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>
        )}

        {/* Ahead of the built-in buttons, so they stay reachable when the built-in buttons overflow. */}
        {actions.slice(0, shownActions).map((action) => (
          <ActionButton key={action.id} action={action} library={library} onClick={() => onAction?.(action)} />
        ))}
        {shownActions < actions.length && (
          <ActionMenu
            title="More actions"
            actions={actions.slice(shownActions)}
            library={library}
            onSelect={(action) => onAction?.(action)}
            className="h-7 w-7 border border-[var(--border)] text-[var(--text-secondary)]"
          />
        )}
        {hasActions && (
          // Off-screen copies, used to measure how many host actions fit.
          <div ref={measureRef} aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 flex h-0 overflow-hidden">
            {actions.map((action) => (
              <ActionButton key={action.id} action={action} library={library} />
            ))}
          </div>
        )}

        <Button variant="ghost" size="sm" onClick={onNew} title="New workflow">
          <FilePlus2 className="h-3.5 w-3.5" />
          New
        </Button>

        {showImport && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".bpmn,.xml"
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              title="Import BPMN 2.0 XML"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </Button>
          </>
        )}

        {showValidate && (
          <Button
            variant={validationOpen ? 'secondary' : 'outline'}
            size="sm"
            onClick={onToggleValidation}
            title="Validate diagram"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Validate
            {violationCount > 0 && (
              <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-bold text-white">
                {violationCount}
              </span>
            )}
          </Button>
        )}

        {showEventLog && (
          <Button
            variant={eventLogOpen ? 'secondary' : 'outline'}
            size="sm"
            onClick={onToggleEventLog}
            title="Canvas event log"
          >
            <ListTree className="h-3.5 w-3.5" />
            Events
            {eventLogCount > 0 && (
              <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white">
                {eventLogCount}
              </span>
            )}
          </Button>
        )}

        {showExport && (
          <Button variant="default" size="sm" onClick={onExportXml} title="Export BPMN 2.0 XML">
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
        )}

        {showTheme && (
          <>
            <div className="mx-1 h-4 w-px bg-[var(--border)]" />
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleDarkMode}
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
