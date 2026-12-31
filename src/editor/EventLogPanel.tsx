import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Trash2, X } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import {
  CANVAS_EVENT_TYPES,
  type CanvasEvent,
  type CanvasEventType,
  type EventLogSettings,
} from '@/events';
import { Button } from '@/components/ui/button';

interface EventLogPanelProps {
  open: boolean;
  entries: CanvasEvent[];
  settings: EventLogSettings;
  onClose: () => void;
  onClear: () => void;
  onSettingsChange: (settings: EventLogSettings) => void;
}

function summarize(event: CanvasEvent): string {
  switch (event.type) {
    case 'element.added':
      return `${event.detail.element.id} · ${event.detail.element.name || event.detail.element.type}`;
    case 'element.removed':
      return `${event.detail.element.id} · ${event.detail.element.name || event.detail.element.type}`;
    case 'connection.added':
      return `${event.detail.connection.id} · ${event.detail.connection.source} → ${event.detail.connection.target}`;
    case 'connection.removed':
      return `${event.detail.connection.id} · ${event.detail.connection.source} → ${event.detail.connection.target}`;
    case 'element.moved':
      return `${event.detail.elementId}`;
    case 'element.parentChanged':
      return `${event.detail.elementId} · ${event.detail.previousParentId ?? '—'} → ${event.detail.nextParentId ?? '—'}`;
    case 'diagram.replaced':
      return `${event.detail.elements.length} elements · ${event.detail.connections.length} connections`;
    case 'element.idChanged':
    case 'connection.idChanged':
      return `${event.detail.oldId} → ${event.detail.newId}`;
    case 'element.propertiesChanged':
      return `${event.detail.elementId} · ${changedKeys(event.detail.changes)}`;
    case 'connection.propertiesChanged':
      return `${event.detail.connectionId} · ${changedKeys(event.detail.changes)}`;
    case 'process.propertiesChanged':
      return changedKeys(event.detail.changes);
    case 'selection.changed': {
      const ids = [...event.detail.elementIds, ...event.detail.connectionIds];
      return ids.length === 0 ? 'nothing selected' : ids.join(', ');
    }
    case 'history.undo':
    case 'history.redo':
      return event.detail.entries.map((entry) => entry.label).join(', ');
    case 'history.changed':
      return `undo ${event.detail.canUndo ? 'on' : 'off'} · redo ${event.detail.canRedo ? 'on' : 'off'}`;
    case 'element.fieldClicked':
      return `${event.detail.elementId} · ${event.detail.direction} ${event.detail.name}`;
    case 'action.triggered':
      return `${event.detail.label} · ${event.detail.elementId ?? event.detail.categoryLabel ?? event.detail.menu}`;
  }
}

function changedKeys(changes: { key: string }[]): string {
  return changes.map((change) => change.key).join(', ');
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const TYPE_LABELS: Record<CanvasEventType, string> = {
  'element.added': 'Element added',
  'element.removed': 'Element removed',
  'connection.added': 'Connection added',
  'connection.removed': 'Connection removed',
  'element.moved': 'Element moved',
  'element.parentChanged': 'Parent changed',
  'diagram.replaced': 'Diagram replaced',
  'element.idChanged': 'Element id changed',
  'connection.idChanged': 'Connection id changed',
  'element.propertiesChanged': 'Element properties changed',
  'connection.propertiesChanged': 'Connection properties changed',
  'process.propertiesChanged': 'Process properties changed',
  'selection.changed': 'Selection changed',
  'history.undo': 'Host undo',
  'history.redo': 'Host redo',
  'history.changed': 'History changed',
  'action.triggered': 'Host action',
  'element.fieldClicked': 'Field clicked',
};

export function EventLogPanel({
  open,
  entries,
  settings,
  onClose,
  onClear,
  onSettingsChange,
}: EventLogPanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const ordered = useMemo(() => entries, [entries]);

  const setTypeEnabled = (type: CanvasEventType, enabled: boolean) => {
    onSettingsChange({
      ...settings,
      types: { ...settings.types, [type]: enabled },
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="absolute top-3 left-3 z-30 flex max-h-[70cqh] w-[22rem] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5">
            <div>
              <h2 className="text-xs font-semibold text-[var(--text-primary)]">Event log</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {entries.length === 0
                  ? 'No events this session'
                  : `${entries.length} event${entries.length === 1 ? '' : 's'}`}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={onClear}
                title="Clear log"
                disabled={entries.length === 0}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
              <button
                type="button"
                onClick={onClose}
                title="Close event log"
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-48 shrink-0 overflow-y-auto border-b border-[var(--border)] px-3.5 py-2.5">
            <p className="mb-2 text-[10px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
              Logged types
            </p>
            <div className="flex flex-col gap-1.5">
              {CANVAS_EVENT_TYPES.map((type) => (
                <label
                  key={type}
                  className="flex cursor-pointer items-center justify-between gap-2 text-[11px] text-[var(--text-primary)]"
                >
                  <span>{TYPE_LABELS[type]}</span>
                  <Switch
                    checked={settings.types[type]}
                    onCheckedChange={(checked) => setTypeEnabled(type, checked)}
                  />
                </label>
              ))}
              <div className="my-1 h-px bg-[var(--border)]" />
              <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] text-[var(--text-primary)]">
                <span>Console</span>
                <Switch
                  checked={settings.consoleEnabled}
                  onCheckedChange={(checked) =>
                    onSettingsChange({ ...settings, consoleEnabled: checked })
                  }
                />
              </label>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-1.5">
            {ordered.length === 0 ? (
              <div className="px-2.5 py-6 text-center text-xs text-[var(--text-secondary)]">
                Canvas changes will appear here.
              </div>
            ) : (
              ordered.map((event) => {
                const expanded = expandedId === event.id;
                return (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : event.id)}
                    className="mb-0.5 flex w-full cursor-pointer flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                        {TYPE_LABELS[event.type]}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                        {formatTime(event.timestamp)}
                      </span>
                    </span>
                    <span className="truncate text-[11px] text-[var(--text-secondary)]">
                      {summarize(event)}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      cause: {event.cause}
                    </span>
                    {expanded && (
                      <pre className="mt-1 max-h-40 overflow-auto rounded-md bg-[var(--surface-subtle)] p-2 font-mono text-[10px] leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
                        {JSON.stringify(event, null, 2)}
                      </pre>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
