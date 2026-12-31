import { Handle, Position, type NodeProps } from '@xyflow/react';
import { motion } from 'framer-motion';
import { Flag } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BpmnNodeData } from '../types';
import { ErrorBadge } from './ErrorBadge';
import { NodeActionMenu } from './NodeActionMenu';
import { NodeExecution } from './NodeExecution';
import { NodeStates } from './NodeStates';
import { nodeAccentColor, nodeAccentSoft } from './nodeAccent';

export function EndEventNode({ data, selected, type }: NodeProps) {
  const nodeData = data as BpmnNodeData;
  const accent = nodeAccentColor(nodeData, type);
  const accentSoft = nodeAccentSoft(nodeData, type);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className={cn(
        'group relative flex h-10 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] pl-1.5 pr-4 shadow-xs transition-all hover:border-[var(--border-hover)] hover:shadow-md',
        selected && 'border-[var(--accent)] ring-2 ring-[var(--accent)]/25',
        nodeData.errors?.length && 'border-[var(--danger)] ring-2 ring-[var(--danger)]/20',
      )}
    >
      <NodeActionMenu selected={selected} />
      <NodeStates />
      <NodeExecution />
      <div
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
        style={{
          backgroundColor: accentSoft,
          color: accent,
        }}
      >
        <Flag className="h-3.5 w-3.5" />
      </div>

      <span className="whitespace-nowrap text-[13px] font-medium text-[var(--text-primary)]">
        {nodeData.name || 'End'}
      </span>

      <ErrorBadge errors={nodeData.errors} />
      <Handle type="target" position={Position.Left} id="left" />
    </motion.div>
  );
}
