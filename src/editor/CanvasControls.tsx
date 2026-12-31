import { Grid2x2, Maximize2, Minus, Plus, Redo2, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CanvasControlsProps {
  canUndo: boolean;
  canRedo: boolean;
  snapToGrid: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  onToggleSnapToGrid: () => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Execution mode keeps zoom and fit, and hides snap, undo and redo. */
  execution?: boolean;
}

export function CanvasControls({
  canUndo,
  canRedo,
  snapToGrid,
  onZoomIn,
  onZoomOut,
  onFitView,
  onToggleSnapToGrid,
  onUndo,
  onRedo,
  execution = false,
}: CanvasControlsProps) {
  const btn =
    'flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-40';

  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 p-1 shadow-md backdrop-blur-xs">
      <button type="button" onClick={onZoomOut} title="Zoom out" className={btn}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={onZoomIn} title="Zoom in" className={btn}>
        <Plus className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={onFitView} title="Fit view" className={btn}>
        <Maximize2 className="h-3.5 w-3.5" />
      </button>

      {!execution && (
        <>
          <div className="mx-0.5 h-4 w-px bg-[var(--border)]" />

          <button
            type="button"
            onClick={onToggleSnapToGrid}
            title={snapToGrid ? 'Snap to grid: ON' : 'Snap to grid: OFF'}
            className={cn(
              btn,
              snapToGrid && 'bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent-soft)]',
            )}
          >
            <Grid2x2 className="h-3.5 w-3.5" />
          </button>

          <div className="mx-0.5 h-4 w-px bg-[var(--border)]" />

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Cmd/Ctrl+Z)"
            className={btn}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Cmd/Ctrl+Shift+Z)"
            className={btn}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </div>
  );
}
