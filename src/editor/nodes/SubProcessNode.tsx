import { Handle, NodeResizeControl, Position, type NodeProps } from '@xyflow/react';
import { Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SUB_PROCESS_MIN_SIZE, SUB_PROCESS_TITLE_HEIGHT } from '@/model';
import type { BpmnNodeData } from '../types';
import { ErrorBadge } from './ErrorBadge';
import { NodeFields } from './NodeFields';
import { ConnectHandle } from './ConnectHandle';
import { NodeActionMenu } from './NodeActionMenu';
import { NodeExecution } from './NodeExecution';
import { NodeLinkGlow } from './NodeLinkGlow';
import { NodeStates } from './NodeStates';
import { useContext } from 'react';
import { ExecutionContext } from '../executionContext';
import { nodeAccentColor, nodeAccentSoft } from './nodeAccent';

/**
 * Inline sub-process (Story 11): a rounded frame with a title bar. Child nodes sit inside it.
 * Only the bottom-right corner resizes the frame, so the top-left origin never moves and the
 * children keep their positions (R11.6).
 */
export function SubProcessNode({ id, data, selected, type }: NodeProps) {
  const nodeData = data as BpmnNodeData;
  const hasError = Boolean(nodeData.errors?.length);
  const accent = nodeAccentColor(nodeData, type);
  const accentSoft = nodeAccentSoft(nodeData, type);
  const execution = useContext(ExecutionContext).execution;

  return (
    <div
      className={cn(
        'group relative h-full w-full rounded-2xl border border-dashed shadow-xs transition-shadow',
        selected && 'ring-2 ring-[var(--accent)]/25',
        hasError && 'ring-2 ring-[var(--danger)]/20',
      )}
      style={{
        borderColor: hasError ? 'var(--danger)' : accent,
        backgroundColor: accentSoft,
      }}
    >
      <NodeActionMenu selected={selected} />
      <NodeLinkGlow />
      <NodeStates />
      <NodeExecution />
      <div
        data-fields-anchor
        className="flex items-center gap-2 rounded-t-2xl border-b border-dashed px-3"
        style={{
          height: SUB_PROCESS_TITLE_HEIGHT,
          borderColor: hasError ? 'var(--danger)' : accent,
          backgroundColor: 'var(--surface)',
        }}
      >
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
          style={{ backgroundColor: accentSoft, color: accent }}
        >
          <Layers className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--text-primary)]">
          {nodeData.name || 'Inline Sub-Process'}
        </span>
        <NodeFields fields={nodeData.fields} anchor="title" />
        <ErrorBadge errors={nodeData.errors} variant="inline" />
      </div>

      <Handle type="target" position={Position.Left} id="left" />
      <ConnectHandle position={Position.Right} id="right" />

      {!execution && (
        <NodeResizeControl
          nodeId={id}
          position="bottom-right"
          minWidth={SUB_PROCESS_MIN_SIZE.width}
          minHeight={SUB_PROCESS_MIN_SIZE.height}
          color={accent}
        />
      )}
    </div>
  );
}
