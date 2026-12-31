import { useContext } from 'react';
import { useNodeId } from '@xyflow/react';
import { Check, LoaderCircle, Pause, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ELEMENT_STATE_LABELS,
  shownIteration,
  shownRetry,
  type ElementExecutionState,
} from '../executionOverlay';
import { elementExecutionOf, ExecutionContext } from '../executionContext';

const ICONS = {
  inProgress: LoaderCircle,
  waiting: Pause,
  completed: Check,
  failed: X,
} as const;

const COLORS: Record<ElementExecutionState, string> = {
  inProgress: 'var(--exec-progress)',
  waiting: 'var(--exec-waiting)',
  completed: 'var(--exec-completed)',
  failed: 'var(--exec-failed)',
};

/**
 * Execution progress of a node: state icon, and iteration or retry counts when they apply.
 * Drawn only in execution mode. An unmarked node stays unchanged.
 */
export function NodeExecution() {
  const id = useNodeId();
  const view = useContext(ExecutionContext);
  const entry = elementExecutionOf(view, id);
  if (!entry) return null;

  const iteration = shownIteration(entry);
  const retry = shownRetry(entry);
  const state = entry.state ?? null;
  if (!state && iteration == null && retry == null) return null;

  const Icon = state ? ICONS[state] : null;
  const label = state ? ELEMENT_STATE_LABELS[state] : null;

  return (
    <>
      {state && Icon && label && (
        <span
          role="img"
          title={label}
          aria-label={label}
          className={cn(
            'absolute -top-1.5 -right-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border bg-[var(--surface)] shadow-sm',
            state === 'inProgress' && 'bpmn-exec-progress',
          )}
          style={{ color: COLORS[state], borderColor: COLORS[state] }}
        >
          <Icon className={cn('h-3 w-3 shrink-0', state === 'inProgress' && 'bpmn-exec-spin')} />
        </span>
      )}
      {(iteration != null || retry != null) && (
        <span className="absolute -bottom-2 left-1/2 z-10 flex -translate-x-1/2 gap-0.5">
          {iteration != null && (
            <span
              title={`Iteration ${iteration}`}
              aria-label={`Iteration ${iteration}`}
              className="rounded-full border border-[var(--exec-iteration)] bg-[var(--surface)] px-1.5 py-px text-[10px] font-medium text-[var(--exec-iteration)] shadow-sm"
            >
              ×{iteration}
            </span>
          )}
          {retry != null && (
            <span
              title={`Retry ${retry}`}
              aria-label={`Retry ${retry}`}
              className="rounded-full border border-[var(--exec-retry)] bg-[var(--surface)] px-1.5 py-px text-[10px] font-medium text-[var(--exec-retry)] shadow-sm"
            >
              ↻{retry}
            </span>
          )}
        </span>
      )}
    </>
  );
}
