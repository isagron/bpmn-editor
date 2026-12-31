import { Handle, Position, type NodeProps } from '@xyflow/react';
import { motion } from 'framer-motion';
import { Globe } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BpmnNodeData } from '../types';
import { ErrorBadge } from './ErrorBadge';
import { NodeSubtitle } from './NodeFields';
import { ConnectHandle } from './ConnectHandle';
import { NodeActionMenu } from './NodeActionMenu';
import { NodeLinkGlow } from './NodeLinkGlow';
import { NodeExecution } from './NodeExecution';
import { NodeStates } from './NodeStates';
import { nodeAccentColor, nodeAccentSoft } from './nodeAccent';

export function ExternalTaskNode({ id, data, selected, type }: NodeProps) {
  const nodeData = data as BpmnNodeData;
  const hasError = Boolean(nodeData.errors?.length);
  const accent = nodeAccentColor(nodeData, type);
  const accentSoft = nodeAccentSoft(nodeData, type);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className={cn(
        'group relative flex w-[240px] items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-3 pr-3.5 pl-4 shadow-xs transition-all hover:border-[var(--border-hover)] hover:shadow-md',
        selected && 'border-[var(--accent)] ring-2 ring-[var(--accent)]/25',
        hasError && !selected && 'border-[var(--danger)]/60',
        hasError && selected && 'border-[var(--danger)] ring-2 ring-[var(--danger)]/25',
      )}
    >
      <NodeActionMenu selected={selected} />
      <NodeLinkGlow />
      <NodeStates />
      <NodeExecution />
      <div
        className="absolute inset-y-0 left-0 w-[3px] rounded-l-[11px]"
        style={{ backgroundColor: hasError ? 'var(--danger)' : accent }}
      />

      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
        style={{
          backgroundColor: hasError ? 'var(--danger-soft)' : accentSoft,
          color: hasError ? 'var(--danger)' : accent,
        }}
      >
        <Globe className="h-[18px] w-[18px]" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-[13px] font-medium leading-snug text-[var(--text-primary)]">
            {nodeData.name || 'External Task'}
          </span>
          <ErrorBadge errors={nodeData.errors} variant="inline" />
        </div>
        <NodeSubtitle text={`External task · ${id}`} fields={nodeData.fields} />
      </div>

      <Handle type="target" position={Position.Left} id="left" />
      <ConnectHandle position={Position.Right} id="right" />
    </motion.div>
  );
}
