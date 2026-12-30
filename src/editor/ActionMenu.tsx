import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Ellipsis } from 'lucide-react';
import type { CustomIconLibrary } from '@/palette';
import { cn } from '@/lib/utils';
import type { ResolvedEditorAction } from './hostActions';
import { ActionIcon } from './icons/ActionIcon';
import { EDITOR_ROOT_CLASS } from './keyboardScope';

interface ActionMenuProps {
  /** Accessible name and tooltip of the button that opens the menu. */
  title: string;
  actions: ResolvedEditorAction[];
  library: CustomIconLibrary;
  onSelect: (action: ResolvedEditorAction) => void;
  className?: string;
}

const GAP = 4;
const MARGIN = 8;

/** A "..." button that opens a dropdown of host actions. Renders nothing without actions. */
export function ActionMenu({ title, actions, library, onSelect, className }: ActionMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const open = root !== null && actions.length > 0;

  const close = (restoreFocus = false) => {
    setRoot(null);
    setPosition(null);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);

  // The menu lives in the editor root, so the palette's scroll area cannot clip it.
  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!open || !root || !trigger || !menu) return;
    const frame = root.getBoundingClientRect();
    const anchor = trigger.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const left = Math.max(MARGIN, Math.min(anchor.right - frame.left - width, frame.width - width - MARGIN));
    const below = anchor.bottom - frame.top + GAP;
    const above = anchor.top - frame.top - GAP - height;
    const top = below + height > frame.height - MARGIN && above >= MARGIN ? above : below;
    setPosition({ left, top });
  }, [open, root, actions]);

  const placed = position !== null;
  useEffect(() => {
    if (placed) items()[0]?.focus({ preventScroll: true });
  }, [placed]);

  useEffect(() => {
    if (root && actions.length === 0) close();
  }, [root, actions.length]);

  useEffect(() => {
    if (!open) return;
    const inside = (target: EventTarget | null) =>
      target instanceof Node && (menuRef.current?.contains(target) || triggerRef.current?.contains(target));
    const onPointerDown = (event: PointerEvent) => {
      if (!inside(event.target)) close();
    };
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && triggerRef.current && event.target.contains(triggerRef.current)) close();
    };
    const onResize = () => close();
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  if (actions.length === 0) return null;
  // Keeps labels aligned when only some actions have an icon.
  const hasIcons = actions.some((action) => action.icon);

  const toggle = () => {
    if (open) close();
    else setRoot(triggerRef.current?.closest<HTMLElement>(`.${EDITOR_ROOT_CLASS}`) ?? null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLButtonElement);
    const focus = (next: number) => {
      event.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    };
    switch (event.key) {
      case 'ArrowDown':
        return focus(index + 1);
      case 'ArrowUp':
        return focus(index - 1);
      case 'Home':
        return focus(0);
      case 'End':
        return focus(list.length - 1);
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        return close(true);
      case 'Tab':
        event.preventDefault();
        return close(true);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            toggle();
          }
        }}
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(
          'flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]',
          open && 'bg-[var(--surface-subtle)] text-[var(--text-primary)]',
          className,
        )}
      >
        <Ellipsis className="h-3.5 w-3.5" />
      </button>
      {open &&
        root &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={title}
            onKeyDown={onKeyDown}
            onBlur={(event) => {
              const next = event.relatedTarget;
              if (next instanceof Node && !event.currentTarget.contains(next) && next !== triggerRef.current) close();
            }}
            style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: placed ? 'visible' : 'hidden' }}
            className="nokey absolute z-40 max-h-[60cqh] max-w-64 min-w-40 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg"
          >
            {actions.map((action) => (
              <button
                key={action.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                title={action.label}
                onClick={() => {
                  close(true);
                  onSelect(action);
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-[var(--text-primary)] outline-none hover:bg-[var(--surface-hover)] focus-visible:bg-[var(--surface-hover)]"
              >
                {action.icon ? (
                  <ActionIcon icon={action.icon} library={library} className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                ) : (
                  hasIcons && <span aria-hidden="true" className="w-3.5 shrink-0" />
                )}
                <span className="truncate">{action.label}</span>
              </button>
            ))}
          </div>,
          root,
        )}
    </>
  );
}
