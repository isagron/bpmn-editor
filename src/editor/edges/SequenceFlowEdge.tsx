import { useContext, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  useStore,
  type EdgeProps,
} from '@xyflow/react';
import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ExecutionContext } from '../executionContext';
import { FlowActionsContext } from '../flowActionsContext';
import type { BpmnEdgeData } from '../types';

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
  const actions = useContext(FlowActionsContext);
  const executionView = useContext(ExecutionContext);
  const execution = executionView.execution;
  const onPath = execution && executionView.path.has(id);
  const [hovered, setHovered] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHide = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };
  const show = () => {
    clearHide();
    setHovered(true);
  };
  const scheduleHide = () => {
    clearHide();
    // Brief delay so the pointer can move from the line onto the control.
    hideTimer.current = setTimeout(() => setHovered(false), 150);
  };
  useEffect(() => clearHide, []);

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const isHighlighted = Boolean(selected || hovered);
  const isDefault = Boolean(edgeData.isDefault);
  const label = edgeData.name?.trim() ?? '';
  const conditionText = label || edgeData.conditionExpression;
  const hasLabel = Boolean(conditionText || isDefault);
  const editing = Boolean(actions?.startEdit) && actions?.editingId === id;
  const showDefaultControl =
    !execution &&
    Boolean(actions && edgeData.canBeDefault) &&
    !editing &&
    (isHighlighted || (Boolean(edgeData.sourceSelected) && !isDefault));
  // Keep the control at a readable size at any zoom, like the node menu.
  const zoom = useStore((s) => (showDefaultControl ? s.transform[2] : 1));
  const controlTitle = isDefault ? 'Remove as default flow' : 'Set as default flow';
  const startEdit = (event: MouseEvent) => {
    if (execution || !actions?.startEdit) return;
    // Keeps React Flow from zooming on the double click.
    event.stopPropagation();
    actions.startEdit(id);
  };

  return (
    <>
      {/* BaseEdge draws a wide invisible hit-area on top, so hover is tracked on the group. */}
      <g onMouseEnter={show} onMouseLeave={scheduleHide} onDoubleClick={startEdit}>
        <BaseEdge
          id={id}
          path={edgePath}
          markerEnd={markerEnd}
          style={{
            stroke: isHighlighted ? 'var(--accent)' : onPath ? 'var(--exec-path)' : 'var(--edge-stroke)',
            strokeWidth: isHighlighted ? 2.25 : onPath ? 2.5 : 1.75,
            transition: 'stroke 150ms ease, stroke-width 150ms ease',
          }}
        />
      </g>

      {(hasLabel || showDefaultControl || editing) && (
        <EdgeLabelRenderer>
          {editing ? (
            <FlowLabelEditor
              x={labelX}
              y={labelY}
              value={label}
              onCommit={(name) => actions?.commitEdit?.(id, name)}
              onCancel={() => actions?.cancelEdit?.()}
            />
          ) : (
            <div
              style={{
                transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              }}
              className={cn('nodrag nopan pointer-events-auto absolute', showDefaultControl && 'z-[1001]')}
              onMouseEnter={show}
              onMouseLeave={scheduleHide}
            >
              {/* Condition / default pills */}
              {hasLabel && (
                <div
                  className="flex cursor-pointer items-center gap-1"
                  onClick={() => actions?.select(id)}
                  onDoubleClick={startEdit}
                >
                  {isDefault && (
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

              {/* Hangs below the label so the label stays in place. */}
              {showDefaultControl && (
                <div
                  className={cn('bpmn-flow-control absolute left-1/2', hasLabel ? 'top-full pt-1' : 'top-1/2')}
                  style={{
                    transformOrigin: '0 0',
                    transform: `scale(${1 / zoom}) translate(-50%, ${hasLabel ? '0' : '-50%'})`,
                  }}
                >
                  <button
                    type="button"
                    title={controlTitle}
                    aria-label={controlTitle}
                    onClick={(e) => {
                      e.stopPropagation();
                      actions?.setDefault(id, !isDefault);
                    }}
                    className={cn(
                      'flex h-6 cursor-pointer items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px] font-medium whitespace-nowrap text-[var(--text-secondary)] shadow-md transition-colors',
                      isDefault
                        ? 'hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                        : 'hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white',
                    )}
                  >
                    {isDefault ? <X className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                    {isDefault ? 'Remove default' : 'Set default'}
                  </button>
                </div>
              )}
            </div>
          )}
        </EdgeLabelRenderer>
      )}
    </>
  );
}

interface FlowLabelEditorProps {
  x: number;
  y: number;
  value: string;
  onCommit: (name: string) => void;
  onCancel: () => void;
}

/** Input shown at a flow's midpoint while its label is edited. */
export function FlowLabelEditor({ x, y, value, onCommit, onCancel }: FlowLabelEditorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    if (save) onCommit(inputRef.current?.value.trim() ?? '');
    else onCancel();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.metaKey || event.ctrlKey) return;
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      finish(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finish(false);
    }
  };

  return (
    <div
      style={{ transform: `translate(-50%, -50%) translate(${x}px,${y}px)` }}
      className="nodrag nopan nokey pointer-events-auto absolute z-[1002]"
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <input
        ref={inputRef}
        type="text"
        defaultValue={value}
        aria-label="Flow label"
        placeholder="Label"
        maxLength={120}
        onBlur={() => finish(true)}
        onKeyDown={onKeyDown}
        className="h-6 w-36 rounded-full border border-[var(--accent)] bg-[var(--surface)] px-2.5 text-center text-[11px] font-medium text-[var(--text-primary)] shadow-md outline-none placeholder:text-[var(--text-muted)]"
      />
    </div>
  );
}
