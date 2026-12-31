import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type SyntheticEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useNodeId, useStore } from '@xyflow/react';
import { AlertCircle, ChevronDown, Link2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FIELD_LISTS, directionOf, type FieldDirection } from '@/model';
import type { ShownField, ShownFields } from '../elementFields';
import { ExecutionContext } from '../executionContext';
import { FieldsContext, type FieldsActions, type SelectedField } from '../fieldsContext';
import { EDITOR_ROOT_CLASS, useEditorKeyDown } from '../keyboardScope';

interface NodeFieldsProps {
  fields?: ShownFields;
  /** `title` anchors the list to the title bar of a sub-process. */
  anchor?: 'node' | 'title';
}

const GAP = 6;
const MARGIN = 8;
const TITLES = { inputs: 'Inputs', outputs: 'Outputs' };

// React events bubble through portals, so these keep the list from reaching the node.
const stop = (event: SyntheticEvent) => event.stopPropagation();

/** Toggle on a node that opens the read-only list of its input and output fields. */
export function NodeFields({ fields, anchor = 'node' }: NodeFieldsProps) {
  const execution = useContext(ExecutionContext).execution;
  const actions = useContext(FieldsContext);
  const nodeId = useNodeId();
  if (execution || !fields || !actions || !nodeId) return null;
  return <FieldsToggle fields={fields} anchor={anchor} actions={actions} nodeId={nodeId} />;
}

/** Subtitle of a task card, with the fields toggle at its end. */
export function NodeSubtitle({ text, fields }: { text: string; fields?: ShownFields }) {
  return (
    <div className="mt-0.5 flex items-center justify-between gap-1.5">
      <div className="min-w-0 truncate text-[11px] leading-tight text-[var(--text-secondary)]">{text}</div>
      <NodeFields fields={fields} />
    </div>
  );
}

function FieldsToggle({
  fields,
  anchor,
  actions,
  nodeId,
}: Required<NodeFieldsProps> & { actions: FieldsActions; nodeId: string }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const current = actions.open?.nodeId === nodeId ? actions.open : null;
  const open = current !== null;
  const { show } = actions;
  const root = open ? (triggerRef.current?.closest<HTMLElement>(`.${EDITOR_ROOT_CLASS}`) ?? null) : null;

  const anchorKey = useStore((s) => {
    if (!open) return '';
    const node = s.nodeLookup.get(nodeId);
    const at = node?.internals.positionAbsolute;
    return `${s.transform.join(',')}|${at?.x},${at?.y}|${node?.measured.width},${node?.measured.height}|${s.width},${s.height}`;
  });
  const canvas = useStore((s) => s.domNode);

  const close = useCallback(
    (restoreFocus = false) => {
      show(null);
      if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
    },
    [show],
  );

  // The list belongs to this toggle, so it does not reopen when the node comes back.
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(
    () => () => {
      if (openRef.current) show(null);
    },
    [show],
  );

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const list = listRef.current;
    if (!root || !trigger || !list) return;
    const target = trigger.closest(anchor === 'title' ? '[data-fields-anchor]' : '.react-flow__node') ?? trigger;
    const frame = root.getBoundingClientRect();
    const area = (canvas ?? root).getBoundingClientRect();
    const box = target.getBoundingClientRect();
    if (box.right < area.left || box.left > area.right || box.bottom < area.top || box.top > area.bottom) {
      close();
      return;
    }
    const width = list.offsetWidth;
    const height = list.offsetHeight;
    const minLeft = area.left - frame.left + MARGIN;
    const minTop = area.top - frame.top + MARGIN;
    const maxLeft = area.right - frame.left - width - MARGIN;
    const maxTop = area.bottom - frame.top - height - MARGIN;
    const start = (anchor === 'title' ? box.right - width : box.left) - frame.left;
    const left = Math.max(minLeft, Math.min(start, maxLeft));
    const below = box.bottom - frame.top + GAP;
    const above = box.top - frame.top - GAP - height;
    const top = below > maxTop && above >= minTop ? above : Math.max(minTop, Math.min(below, maxTop));
    setPosition((prev) => (prev && prev.left === left && prev.top === top ? prev : { left, top }));
  }, [root, canvas, anchor, close]);

  useLayoutEffect(() => {
    if (root) place();
    else setPosition(null);
  }, [root, place, fields, anchorKey, actions.selected]);

  // Keep the linked fields in view when the selected row grows.
  const selectedField = actions.selected?.field;
  useEffect(() => {
    if (selectedField) listRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedField]);

  const placed = position !== null;
  useEffect(() => {
    const list = listRef.current;
    if (!placed || !current || !list) return;
    const wanted = current.focus;
    const row = wanted
      ? [...list.querySelectorAll<HTMLElement>('[data-field]')].find(
          (el) => el.dataset.field === wanted.name && el.dataset.direction === wanted.direction,
        )
      : undefined;
    (row ?? list).focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
  }, [placed, current]);

  useEffect(() => {
    if (!open) return;
    // Clicks outside the canvas, such as in the host's form, leave the list open.
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || !canvas?.contains(target)) return;
      if (triggerRef.current?.contains(target) || target.closest('.react-flow__panel')) return;
      close();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, canvas, close]);

  useEditorKeyDown(triggerRef, open, (event) => {
    if (event.key === 'Escape') close(true);
  });

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey) return;
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-field]')];
      const at = rows.indexOf(document.activeElement as HTMLElement);
      const next = event.key === 'ArrowDown' ? Math.min(at + 1, rows.length - 1) : Math.max(at - 1, 0);
      rows[next]?.focus();
    }
  };

  const count = fields.inputs.length + fields.outputs.length;
  const label = `${count} field${count === 1 ? '' : 's'}`;
  const errors = new Map<string, string>();
  for (const list of FIELD_LISTS) {
    for (const field of fields[list]) {
      if (field.error !== undefined) errors.set(`${directionOf(list)}:${field.name}`, field.error);
    }
  }
  const message = errors.get(hovered ?? '') ?? errors.get(focused ?? '');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={`${open ? 'Hide' : 'Show'} ${label}`}
        aria-label={`${open ? 'Hide' : 'Show'} ${label}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          if (open) close();
          else show({ nodeId });
        }}
        onDoubleClick={stop}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ' || event.key.startsWith('Arrow')) event.stopPropagation();
        }}
        className={cn(
          'bpmn-fields-toggle nodrag nopan -my-0.5 flex h-[18px] shrink-0 cursor-pointer items-center gap-0.5 rounded-md border border-[var(--border)] px-1 text-[10px] leading-none font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]',
          open && 'border-[var(--accent)] text-[var(--accent)]',
        )}
      >
        {count}
        <ChevronDown className={cn('h-3 w-3 transition-transform', open && 'rotate-180')} />
      </button>
      {root &&
        createPortal(
          <div
            ref={listRef}
            role="dialog"
            aria-label="Input and output fields"
            tabIndex={-1}
            onClick={stop}
            onDoubleClick={stop}
            onKeyDown={onListKeyDown}
            onMouseDown={stop}
            onPointerDown={stop}
            onContextMenu={stop}
            style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: placed ? 'visible' : 'hidden' }}
            className="nokey absolute z-40 flex max-h-[min(360px,50cqh)] w-64 max-w-[calc(100%-16px)] cursor-default flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] text-left shadow-xl outline-none"
          >
            <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto p-2.5" onMouseLeave={() => setHovered(null)}>
              {FIELD_LISTS.map((list) =>
                fields[list].length === 0 ? null : (
                  <section key={list} aria-label={TITLES[list]} className="shrink-0">
                    <h4 className="mb-1.5 px-0.5 text-[10px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
                      {TITLES[list]}
                    </h4>
                    <ul className="flex flex-col gap-1">
                      {fields[list].map((field) => {
                        const direction = directionOf(list);
                        const key = `${direction}:${field.name}`;
                        const selected =
                          actions.selected?.field.direction === direction && actions.selected.field.name === field.name
                            ? actions.selected
                            : null;
                        return (
                          <li key={field.name}>
                            <FieldRow
                              field={field}
                              direction={direction}
                              selected={selected}
                              onMouseEnter={() => setHovered(key)}
                              onFocus={() => {
                                setHovered(null);
                                setFocused(key);
                              }}
                              onBlur={() => setFocused(null)}
                              onClick={() => actions.click(nodeId, { direction, name: field.name })}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ),
              )}
            </div>
            {errors.size > 0 && (
              // Fixed height, so showing a message does not move the rows.
              <div
                aria-hidden
                title={message}
                className="flex h-11 shrink-0 items-center border-t border-[var(--border)] px-3 text-[11px] leading-snug"
              >
                <span className={cn('line-clamp-2 break-words', message ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]')}>
                  {message ?? `${errors.size} invalid field${errors.size === 1 ? '' : 's'}. Hover over one for details.`}
                </span>
              </div>
            )}
          </div>,
          root,
        )}
    </>
  );
}

interface FieldRowProps {
  field: ShownField;
  direction: FieldDirection;
  selected: SelectedField | null;
  onMouseEnter?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onClick?: () => void;
}

/** One field of the list. The selected one names the fields it is linked to. */
export function FieldRow({ field, direction, selected, ...handlers }: FieldRowProps) {
  const invalid = field.error !== undefined;
  const linked = selected?.linked ?? [];
  return (
    <button
      type="button"
      data-field={field.name}
      data-direction={direction}
      title={field.type ? `${field.name}: ${field.type}` : field.name}
      aria-invalid={invalid || undefined}
      aria-pressed={selected !== null}
      {...handlers}
      className={cn(
        'block w-full cursor-pointer rounded-md border px-2 py-1.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]',
        invalid
          ? 'border-[var(--danger)] bg-[var(--danger-soft)]'
          : selected
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'border-[var(--border)] hover:border-[var(--border-hover)] hover:bg-[var(--surface-subtle)]',
        invalid && selected && 'ring-1 ring-[var(--danger)]',
      )}
    >
      <span className="flex items-center gap-1.5">
        {invalid && <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />}
        <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">{field.name}</span>
        {field.type && (
          <span className="max-w-[45%] shrink-0 truncate text-[11px] text-[var(--text-muted)]">{field.type}</span>
        )}
      </span>
      {invalid && <span className="sr-only">{field.error}</span>}
      {linked.length > 0 && (
        <span className="mt-1 flex flex-col gap-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">
          {linked.map((l) => {
            const text = `${direction === 'input' ? 'from' : 'used by'} ${l.elementName} · ${l.field}`;
            return (
              <span key={`${l.elementId}:${l.field}`} title={text} className="flex items-start gap-1">
                <Link2 aria-hidden className="mt-0.5 h-3 w-3 shrink-0 text-[var(--dependency)]" />
                <span className="min-w-0 break-words">{text}</span>
              </span>
            );
          })}
        </span>
      )}
    </button>
  );
}
