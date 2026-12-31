import { Handle, Position, type NodeProps } from '@xyflow/react';
import { motion } from 'framer-motion';
import { Merge, Split } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BpmnNodeData } from '../types';
import { ErrorBadge } from './ErrorBadge';
import { ConnectHandle } from './ConnectHandle';
import { NodeActionMenu } from './NodeActionMenu';
import { NodeExecution } from './NodeExecution';
import { NodeStates } from './NodeStates';
import { nodeAccentColor, nodeAccentSoft } from './nodeAccent';

export function MultiRouterNode({ data, selected, type }: NodeProps) {
  const nodeData = data as BpmnNodeData;
  const mode = nodeData.gatewayMode ?? null;
  const Icon = mode === 'join' ? Merge : Split;
  const accent = nodeAccentColor(nodeData, type);
  const accentSoft = nodeAccentSoft(nodeData, type);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className={cn(
        'group relative flex min-w-[152px] items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2.5 pr-3.5 pl-3.5 shadow-xs transition-all hover:border-[var(--border-hover)] hover:shadow-md',
        selected && 'border-[var(--accent)] ring-2 ring-[var(--accent)]/25',
      )}
    >
      <NodeActionMenu selected={selected} gatewayMode={mode} offset={28} />
      <NodeStates />
      <NodeExecution />
      <div
        className="absolute inset-y-0 left-0 w-[3px] rounded-l-[11px]"
        style={{ backgroundColor: accent }}
      />

      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        style={{
          backgroundColor: accentSoft,
          color: accent,
        }}
      >
        <Icon className="h-4 w-4" />
      </div>

      <div className="min-w-0">
        <div className="truncate text-[13px] font-medium leading-tight text-[var(--text-primary)]">
          {nodeData.name || 'Multi Router'}
        </div>
        <div className="mt-0.5 text-[10px] font-medium text-[var(--text-muted)]">
          {mode ? `Inclusive ${mode}` : 'Inclusive'}
        </div>
      </div>

      <ErrorBadge errors={nodeData.errors} />
      <Handle type="target" position={Position.Left} id="left" />
      <ConnectHandle position={Position.Right} id="right" />
      <ConnectHandle position={Position.Top} id="top" />
      {/* Beside the plus button, so both stay reachable. */}
      {mode === 'join' && <Handle type="target" position={Position.Top} id="top-target" style={{ left: '25%' }} />}
      <ConnectHandle position={Position.Bottom} id="bottom" />
    </motion.div>
  );
}
