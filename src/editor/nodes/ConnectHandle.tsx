import { useContext, useEffect, useRef } from 'react';
import { Handle, Position, useNodeId } from '@xyflow/react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ConnectSide } from '../connectedElement';
import { CONNECT_DRAG_THRESHOLD, ConnectHandleContext } from '../connectHandleContext';
import { ExecutionContext } from '../executionContext';

const SIDES: Record<Position, ConnectSide> = {
  [Position.Right]: 'right',
  [Position.Left]: 'right',
  [Position.Top]: 'top',
  [Position.Bottom]: 'bottom',
};

/**
 * Outgoing connection point drawn as a plus button. A click opens the element menu and a drag
 * connects to another element. The handle itself keeps its small size, so flows start at the
 * node's edge, and the larger button is drawn inside it.
 */
export function ConnectHandle({ id, position }: { id: string; position: Position }) {
  const nodeId = useNodeId();
  const execution = useContext(ExecutionContext).execution;
  const actions = useContext(ConnectHandleContext);
  const dragged = useRef(false);
  const stopTracking = useRef<(() => void) | null>(null);
  useEffect(() => () => stopTracking.current?.(), []);

  const open = actions?.active?.nodeId === nodeId && actions?.active?.handleId === id;
  const title = 'Click to add an element, or drag to connect';

  const toggle = (anchor: HTMLElement) => {
    if (nodeId) actions?.toggle({ nodeId, handleId: id, side: SIDES[position] }, anchor);
  };

  // React Flow starts a connection once the pointer passes the threshold. The click that
  // follows such a drag must not open the menu.
  const track = (x: number, y: number) => {
    stopTracking.current?.();
    dragged.current = false;
    const check = (nextX: number, nextY: number) => {
      if (Math.hypot(nextX - x, nextY - y) > CONNECT_DRAG_THRESHOLD) dragged.current = true;
    };
    const onMouseMove = (event: MouseEvent) => check(event.clientX, event.clientY);
    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch) check(touch.clientX, touch.clientY);
    };
    const stop = () => {
      document.removeEventListener('mousemove', onMouseMove, true);
      document.removeEventListener('touchmove', onTouchMove, true);
      document.removeEventListener('mouseup', stop, true);
      document.removeEventListener('touchend', stop, true);
      stopTracking.current = null;
    };
    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('touchmove', onTouchMove, true);
    document.addEventListener('mouseup', stop, true);
    document.addEventListener('touchend', stop, true);
    stopTracking.current = stop;
  };

  // React Flow routes sequence flows from source handles. Keep an inert handle in
  // execution mode so the lines stay attached while the plus button stays hidden.
  if (execution) {
    return (
      <Handle
        type="source"
        id={id}
        position={position}
        className="bpmn-connect-handle"
        isConnectable={false}
        aria-hidden="true"
      />
    );
  }

  return (
    <Handle
      type="source"
      id={id}
      position={position}
      className={cn('bpmn-connect-handle', open && 'is-open')}
      role="button"
      tabIndex={0}
      title={open ? undefined : title}
      aria-label={`Add or connect an element (${SIDES[position]})`}
      aria-haspopup="dialog"
      aria-expanded={open}
      onMouseDown={(event) => {
        if (event.button === 0) track(event.clientX, event.clientY);
      }}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        if (touch) track(touch.clientX, touch.clientY);
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (dragged.current) {
          dragged.current = false;
          return;
        }
        toggle(event.currentTarget);
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        toggle(event.currentTarget);
      }}
    >
      <span className="bpmn-connect-button">
        <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
      </span>
    </Handle>
  );
}
