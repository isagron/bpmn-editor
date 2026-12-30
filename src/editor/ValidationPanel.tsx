import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { ValidationViolation } from '@/model';

interface ValidationPanelProps {
  open: boolean;
  violations: ValidationViolation[];
  onClose: () => void;
  onSelect: (elementId: string) => void;
}

export function ValidationPanel({ open, violations, onClose, onSelect }: ValidationPanelProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="absolute top-3 right-3 z-30 flex max-h-[60cqh] w-80 flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5">
            <div>
              <h2 className="text-xs font-semibold text-[var(--text-primary)]">Validation</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {violations.length === 0
                  ? 'No issues found'
                  : `${violations.length} issue${violations.length === 1 ? '' : 's'}`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              title="Close validation"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-1.5">
            {violations.length === 0 ? (
              <div className="flex items-center gap-2 px-2.5 py-6 text-xs text-[var(--text-secondary)]">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                The diagram follows all rules.
              </div>
            ) : (
              violations.map((v, index) => (
                <button
                  key={`${v.ruleId}-${v.elementId}-${index}`}
                  type="button"
                  disabled={v.elementId === undefined}
                  onClick={() => v.elementId !== undefined && onSelect(v.elementId)}
                  className="flex w-full cursor-pointer flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--surface-subtle)] disabled:cursor-default disabled:hover:bg-transparent"
                >
                  <span className="flex items-start gap-2 text-xs text-[var(--text-primary)]">
                    <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="break-words">{v.message}</span>
                      <span className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                        {v.elementId ?? 'Workflow'}
                      </span>
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

/** Shows workflow errors on the canvas when the Validate button is hidden. */
export function WorkflowErrorsIndicator({
  violations,
  onOpen,
}: {
  violations: ValidationViolation[];
  onOpen: () => void;
}) {
  if (violations.length === 0) return null;
  const more = violations.length - 1;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={violations.map((v) => v.message).join('\n')}
      className="absolute top-3 right-3 z-20 flex max-w-80 cursor-pointer items-start gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-left text-xs text-[var(--danger)] shadow-md"
    >
      <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
      <span>
        {violations[0].message}
        {more > 0 && ` (+${more} more)`}
      </span>
    </button>
  );
}
