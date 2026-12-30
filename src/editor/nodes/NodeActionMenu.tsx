import { useContext, useEffect, useRef, useState } from 'react';
import { NodeToolbar, Position, useNodeId, useReactFlow, useStore } from '@xyflow/react';
import { ArrowLeftRight, Trash2 } from 'lucide-react';
import type { GatewayMode } from '@/model';
import { GatewayModeContext } from '../gatewayModeContext';

interface NodeActionMenuProps {
  /** When true the menu stays visible even without hover. */
  selected?: boolean;
  /** Effective mode of a gateway. Present only on gateways that have a mode. */
  gatewayMode?: GatewayMode | null;
  /** Distance from the node in screen pixels. */
  offset?: number;
}

/**
 * Floating action strip above a node. Visible on hover or while selected.
 * Delete goes through React Flow so connected edges and nested children are removed with the node.
 */
export function NodeActionMenu({ selected = false, gatewayMode, offset = 8 }: NodeActionMenuProps) {
  const id = useNodeId();
  const setGatewayMode = useContext(GatewayModeContext);
  const modeTargets: GatewayMode[] =
    gatewayMode === undefined || !setGatewayMode ? [] : gatewayMode === null ? ['fork', 'join'] : [gatewayMode === 'fork' ? 'join' : 'fork'];
  const { deleteElements } = useReactFlow();
  const domNode = useStore((s) => s.domNode);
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
    // Brief delay so the pointer can move from the node onto the portaled toolbar.
    hideTimer.current = setTimeout(() => setHovered(false), 120);
  };

  useEffect(() => {
    if (!id) return;
    const el = domNode?.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
    if (!el) return;

    el.addEventListener('mouseenter', show);
    el.addEventListener('mouseleave', scheduleHide);
    return () => {
      el.removeEventListener('mouseenter', show);
      el.removeEventListener('mouseleave', scheduleHide);
      clearHide();
    };
  }, [id, domNode]);

  return (
    <NodeToolbar
      isVisible={selected || hovered}
      position={Position.Top}
      offset={offset}
      align="center"
      className="nopan nodrag"
      onMouseEnter={show}
      onMouseLeave={scheduleHide}
    >
      <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 shadow-md">
        {modeTargets.map((mode) => (
          <button
            key={mode}
            type="button"
            className="nodrag nopan flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            title={`Switch to ${mode}`}
            aria-label={`Switch to ${mode}`}
            onClick={(event) => {
              event.stopPropagation();
              if (id) setGatewayMode?.(id, mode);
            }}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Switch to {mode}
          </button>
        ))}
        <button
          type="button"
          className="nodrag nopan flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
          title="Delete"
          aria-label="Delete"
          onClick={(event) => {
            event.stopPropagation();
            if (!id) return;
            void deleteElements({ nodes: [{ id }] });
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </NodeToolbar>
  );
}
