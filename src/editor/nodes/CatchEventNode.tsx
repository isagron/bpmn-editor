import { Handle, Position, type NodeProps } from '@xyflow/react';
import { motion } from 'framer-motion';
import { CalendarClock, Mail, Timer, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BpmnNodeData } from '../types';
import { ErrorBadge } from './ErrorBadge';
import { ConnectHandle } from './ConnectHandle';
import { NodeActionMenu } from './NodeActionMenu';
import { NodeExecution } from './NodeExecution';
import { NodeStates } from './NodeStates';
import { catchEventSummary, isCatchEventType, type CatchEventType } from './catchEventSummary';
import { nodeAccentColor, nodeAccentSoft } from './nodeAccent';

const VISUALS: Record<CatchEventType, { label: string; Icon: LucideIcon }> = {
  timerEvent: { label: 'Timer', Icon: Timer },
  scheduleEvent: { label: 'Schedule', Icon: CalendarClock },
  messageEvent: { label: 'Message', Icon: Mail },
};

/**
 * Intermediate catch event: Timer, Schedule or Message. One component serves all three,
 * and the React Flow node type picks the icon and the summary line.
 */
export function CatchEventNode({ type, data, selected }: NodeProps) {
  const nodeData = data as BpmnNodeData;
  const kind = isCatchEventType(type) ? type : 'timerEvent';
  const { label, Icon } = VISUALS[kind];
  const summary = catchEventSummary(kind, nodeData.properties ?? {});
  const accent = nodeAccentColor(nodeData, type);
  const accentSoft = nodeAccentSoft(nodeData, type);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className={cn(
        'group relative flex min-h-10 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] py-1 pl-1.5 pr-4 shadow-xs transition-all hover:border-[var(--border-hover)] hover:shadow-md',
        selected && 'border-[var(--accent)] ring-2 ring-[var(--accent)]/25',
        nodeData.errors?.length && 'border-[var(--danger)] ring-2 ring-[var(--danger)]/20',
      )}
    >
      <NodeActionMenu selected={selected} />
      <NodeStates />
      <NodeExecution />
      <Handle type="target" position={Position.Left} id="left" />

      <div
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
        style={{
          backgroundColor: accentSoft,
          color: accent,
        }}
      >
        <Icon className="h-3.5 w-3.5" />
      </div>

      <div className="flex min-w-0 flex-col leading-tight">
        <span className="whitespace-nowrap text-[13px] font-medium text-[var(--text-primary)]">
          {nodeData.name || label}
        </span>
        <span dir="auto" className="whitespace-nowrap text-left text-[11px] text-[var(--text-muted)]">{summary}</span>
      </div>

      <ErrorBadge errors={nodeData.errors} />
      <ConnectHandle position={Position.Right} id="right" />
    </motion.div>
  );
}
