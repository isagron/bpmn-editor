import { Check, LoaderCircle, OctagonX, Pause, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  workflowLabel,
  type WorkflowExecution,
  type WorkflowExecutionState,
} from './executionOverlay';

const ICONS = {
  inProgress: LoaderCircle,
  paused: Pause,
  completed: Check,
  failed: X,
  terminated: OctagonX,
} as const;

const COLORS: Record<WorkflowExecutionState, string> = {
  inProgress: 'var(--exec-progress)',
  paused: 'var(--exec-waiting)',
  completed: 'var(--exec-completed)',
  failed: 'var(--exec-failed)',
  terminated: 'var(--exec-terminated)',
};

/** Compact workflow-state badge drawn on the execution canvas. */
export function WorkflowExecutionBadge({ workflow }: { workflow: WorkflowExecution | null }) {
  if (!workflow) return null;
  const Icon = ICONS[workflow.state];
  const label = workflowLabel(workflow);
  return (
    <div
      role="status"
      aria-label={label}
      className="pointer-events-none flex items-center gap-1.5 rounded-full border bg-[var(--surface)]/95 px-2.5 py-1 text-[12px] font-medium shadow-md backdrop-blur-xs"
      style={{ color: COLORS[workflow.state], borderColor: COLORS[workflow.state] }}
    >
      <Icon className={cn('h-3.5 w-3.5 shrink-0', workflow.state === 'inProgress' && 'bpmn-exec-spin')} />
      <span>{label}</span>
    </div>
  );
}
