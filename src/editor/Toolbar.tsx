import { useEffect, useRef, useState, type ChangeEvent } from 'react';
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
}: ToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(processName);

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
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-3.5">
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-7 w-7 items-center justify-center rounded-lg"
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
            className="cursor-text rounded-md px-2 py-1 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
          >
            {processName || 'Untitled Workflow'}
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="mr-1 hidden h-8 cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] sm:flex"
        >
          <span>Add node...</span>
          <kbd className="flex items-center gap-0.5 rounded bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] shadow-2xs ring-1 ring-[var(--border)]">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>

        <Button variant="ghost" size="sm" onClick={onNew} title="New workflow">
          <FilePlus2 className="h-3.5 w-3.5" />
          New
        </Button>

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

        <Button variant="default" size="sm" onClick={onExportXml} title="Export BPMN 2.0 XML">
          <Download className="h-3.5 w-3.5" />
          Export
        </Button>

        <div className="mx-1 h-4 w-px bg-[var(--border)]" />

        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleDarkMode}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>
    </header>
  );
}
