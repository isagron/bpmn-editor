import { useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { Cog, GitBranch, GitFork, Plus, Split, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BpmnNodeType } from '@/model';
import type { BpmnEdgeData } from '../types';

const INSERT_OPTIONS: Array<{
  type: BpmnNodeType;
  label: string;
  colorVar: string;
  softVar: string;
  Icon: typeof Cog;
}> = [
  {
    type: 'serviceTask',
    label: 'Service Task',
    colorVar: 'var(--node-service)',
    softVar: 'var(--node-service-soft)',
    Icon: Cog,
  },
  {
    type: 'userTask',
    label: 'User Task',
    colorVar: 'var(--node-user)',
    softVar: 'var(--node-user-soft)',
    Icon: UserRound,
  },
  {
    type: 'exclusiveGateway',
    label: 'Decision',
    colorVar: 'var(--node-decision)',
    softVar: 'var(--node-decision-soft)',
    Icon: GitBranch,
  },
  {
    type: 'parallelGateway',
    label: 'Parallel',
    colorVar: 'var(--node-parallel)',
    softVar: 'var(--node-parallel-soft)',
    Icon: GitFork,
  },
  {
    type: 'inclusiveGateway',
    label: 'Multi Router',
    colorVar: 'var(--node-router)',
    softVar: 'var(--node-router-soft)',
    Icon: Split,
  },
];

export function SequenceFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  selected,
  data,
}: EdgeProps) {
  const edgeData = (data ?? {}) as BpmnEdgeData;
  const [hovered, setHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const isHighlighted = selected || hovered || menuOpen;
  const conditionText = edgeData.name || edgeData.conditionExpression;

  return (
    <>
      {/* Invisible wide hit-area for easier hover/selection */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={18}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      />

      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: isHighlighted ? 'var(--accent)' : 'var(--edge-stroke)',
          strokeWidth: isHighlighted ? 2.25 : 1.75,
          transition: 'stroke 150ms ease, stroke-width 150ms ease',
        }}
      />

      <EdgeLabelRenderer>
        <div
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
          }}
          className="nodrag nopan pointer-events-auto absolute flex flex-col items-center gap-1"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => {
            setHovered(false);
            setMenuOpen(false);
          }}
        >
          {/* Condition / default pills */}
          {(conditionText || edgeData.isDefault) && (
            <div className="flex items-center gap-1">
              {edgeData.isDefault && (
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] shadow-2xs">
                  default
                </span>
              )}
              {conditionText && (
                <span
                  className={cn(
                    'max-w-[160px] truncate rounded-full border bg-[var(--surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-primary)] shadow-2xs',
                    isHighlighted ? 'border-[var(--accent)]' : 'border-[var(--border)]',
                  )}
                  title={conditionText}
                >
                  {conditionText}
                </span>
              )}
            </div>
          )}

          {/* Midpoint "+" button to insert a node */}
          {edgeData.onInsertNode && (
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((v) => !v);
                }}
                title="Insert node here"
                className={cn(
                  'flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] shadow-xs transition-all hover:scale-110 hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white',
                  isHighlighted ? 'opacity-100 scale-100' : 'opacity-0 scale-90',
                )}
              >
                <Plus className="h-3 w-3" />
              </button>

              {menuOpen && (
                <div className="absolute top-6 left-1/2 z-50 w-40 -translate-x-1/2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg">
                  <div className="px-2 py-1 text-[10px] font-medium text-[var(--text-muted)]">
                    Insert step
                  </div>
                  {INSERT_OPTIONS.map(({ type, label, colorVar, softVar, Icon }) => (
                    <button
                      key={type}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        edgeData.onInsertNode?.(id, type);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-md"
                        style={{ backgroundColor: softVar, color: colorVar }}
                      >
                        <Icon className="h-3 w-3" />
                      </span>
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
