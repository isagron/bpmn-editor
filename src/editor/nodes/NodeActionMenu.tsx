import { useEffect, useRef, useState } from 'react';
import { NodeToolbar, Position, useNodeId, useReactFlow } from '@xyflow/react';
import { Trash2 } from 'lucide-react';

interface NodeActionMenuProps {
  /** When true the menu stays visible even without hover. */
  selected?: boolean;
}

/**
 * Floating action strip above a node. Visible on hover or while selected.
 * Delete goes through React Flow so connected edges and nested children are removed with the node.
 */
export function NodeActionMenu({ selected = false }: NodeActionMenuProps) {
  const id = useNodeId();
  const { deleteElements } = useReactFlow();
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
    const el = document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
    if (!el) return;

    el.addEventListener('mouseenter', show);
    el.addEventListener('mouseleave', scheduleHide);
    return () => {
      el.removeEventListener('mouseenter', show);
      el.removeEventListener('mouseleave', scheduleHide);
      clearHide();
    };
  }, [id]);

  return (
    <NodeToolbar
      isVisible={selected || hovered}
      position={Position.Top}
      offset={8}
      align="center"
      className="nopan nodrag"
      onMouseEnter={show}
      onMouseLeave={scheduleHide}
    >
      <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 shadow-md">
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
