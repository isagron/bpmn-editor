import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNodeId, useStore } from '@xyflow/react';
import { AlertCircle, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ValidationViolation } from '@/model';
import { ExecutionContext } from '../executionContext';
import { FieldsContext } from '../fieldsContext';
import { EDITOR_ROOT_CLASS, useEditorKeyDown } from '../keyboardScope';

interface ErrorBadgeProps {
  errors?: ValidationViolation[];
  /** `badge` sits on the node's corner. `inline` sits in the node's title row. */
  variant?: 'badge' | 'inline';
}

const GAP = 6;
const MARGIN = 8;

// React events bubble through portals, so these keep the badge and its list from reaching the node.
const stop = (event: SyntheticEvent) => event.stopPropagation();

/** Red marker on a node with validation errors. Clicking it opens the list of those errors. */
export function ErrorBadge({ errors, variant = 'badge' }: ErrorBadgeProps) {
  const execution = useContext(ExecutionContext).execution;
  if (execution || !errors || errors.length === 0) return null;
  return <ErrorPopover errors={errors} variant={variant} />;
}

function ErrorPopover({ errors, variant }: { errors: ValidationViolation[]; variant: 'badge' | 'inline' }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const open = root !== null;
  const nodeId = useNodeId();
  const fields = useContext(FieldsContext);
  // Follow the node while the canvas pans or zooms, or the node moves.
  const anchorKey = useStore((s) => {
    if (!open) return '';
    const node = nodeId ? s.nodeLookup.get(nodeId) : undefined;
    const at = node?.internals.positionAbsolute;
    return `${s.transform.join(',')}|${at?.x},${at?.y}|${node?.measured.width},${node?.measured.height}|${s.width},${s.height}`;
  });
  const canvas = useStore((s) => s.domNode);

  const close = useCallback((restoreFocus = false) => {
    setRoot(null);
    setPosition(null);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  // The list lives in the editor root, so other nodes cannot cover it and zoom does not scale it.
  // It stays over the canvas and closes when the canvas moves the badge out of view.
  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const list = listRef.current;
    if (!root || !trigger || !list) return;
    const frame = root.getBoundingClientRect();
    const area = (canvas ?? root).getBoundingClientRect();
    const anchor = trigger.getBoundingClientRect();
    if (anchor.right < area.left || anchor.left > area.right || anchor.bottom < area.top || anchor.top > area.bottom) {
      close();
      return;
    }
    const width = list.offsetWidth;
    const height = list.offsetHeight;
    const minLeft = area.left - frame.left + MARGIN;
    const minTop = area.top - frame.top + MARGIN;
    const maxLeft = area.right - frame.left - width - MARGIN;
    const maxTop = area.bottom - frame.top - height - MARGIN;
    const left = Math.max(minLeft, Math.min(anchor.left - frame.left, maxLeft));
    const below = anchor.bottom - frame.top + GAP;
    const above = anchor.top - frame.top - GAP - height;
    const top = below > maxTop && above >= minTop ? above : Math.max(minTop, Math.min(below, maxTop));
    setPosition((prev) => (prev && prev.left === left && prev.top === top ? prev : { left, top }));
  }, [root, canvas, errors, anchorKey, close]);

  const placed = position !== null;
  useEffect(() => {
    if (placed) listRef.current?.focus({ preventScroll: true });
  }, [placed]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && (listRef.current?.contains(target) || triggerRef.current?.contains(target))) return;
      close();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, close]);

  useEditorKeyDown(triggerRef, open, (event) => {
    if (event.key === 'Escape') close(true);
  });

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Leave undo and the command palette to the editor.
    if (event.metaKey || event.ctrlKey) return;
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      close(true);
    }
  };

  const count = `${errors.length} issue${errors.length === 1 ? '' : 's'}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={open ? undefined : errors.map((e) => e.message).join('\n')}
        aria-label={`Show ${count}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          if (open) close();
          else setRoot(triggerRef.current?.closest<HTMLElement>(`.${EDITOR_ROOT_CLASS}`) ?? null);
        }}
        onDoubleClick={stop}
        onKeyDown={(event) => {
          // React Flow would otherwise select or move the node.
          if (event.key === 'Enter' || event.key === ' ' || event.key.startsWith('Arrow')) event.stopPropagation();
        }}
        className={cn(
          'nodrag nopan flex cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-115 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--danger)]',
          variant === 'badge'
            ? 'absolute -top-1.5 -right-1.5 z-10 h-4 w-4 bg-[var(--danger)] text-[10px] leading-none font-bold text-white shadow-sm'
            : 'shrink-0 text-[var(--danger)]',
        )}
      >
        {variant === 'badge' ? '!' : <AlertCircle className="h-3.5 w-3.5" />}
      </button>
      {root &&
        createPortal(
          <div
            ref={listRef}
            role="dialog"
            aria-label={count}
            tabIndex={-1}
            onClick={stop}
            onDoubleClick={stop}
            onKeyDown={onListKeyDown}
            onMouseDown={stop}
            onPointerDown={stop}
            onContextMenu={stop}
            onBlur={(event) => {
              const next = event.relatedTarget;
              if (next instanceof Node && !event.currentTarget.contains(next) && next !== triggerRef.current) close();
            }}
            style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: placed ? 'visible' : 'hidden' }}
            className="nokey absolute z-40 flex max-h-[50cqh] w-72 max-w-[calc(100%-16px)] cursor-default flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] text-left shadow-xl outline-none"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--danger)]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {count}
              </span>
              <button
                type="button"
                onClick={() => close(true)}
                title="Close issues"
                aria-label="Close issues"
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <ul className="min-h-0 divide-y divide-[var(--border)] overflow-y-auto">
              {errors.map((error, index) => (
                <li key={`${error.ruleId}-${index}`} className="text-xs break-words text-[var(--text-primary)]">
                  {error.field && fields && nodeId ? (
                    <button
                      type="button"
                      title={`Show ${error.field.direction} ${error.field.name}`}
                      onClick={() => {
                        close();
                        fields.show({ nodeId, focus: error.field });
                      }}
                      className="block w-full cursor-pointer px-3.5 py-2 text-left hover:bg-[var(--surface-subtle)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      {error.message}
                    </button>
                  ) : (
                    <div className="px-3.5 py-2">{error.message}</div>
                  )}
                </li>
              ))}
            </ul>
          </div>,
          root,
        )}
    </>
  );
}
