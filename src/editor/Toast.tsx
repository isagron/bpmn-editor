import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Info } from 'lucide-react';

export interface ToastState {
  id: number;
  message: string;
  tone: 'error' | 'warning' | 'info';
}

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

const TONE_STYLES: Record<ToastState['tone'], string> = {
  error: 'border-[var(--danger)]/40 text-[var(--danger)]',
  warning: 'border-amber-500/40 text-amber-600 dark:text-amber-400',
  info: 'border-[var(--border)] text-[var(--text-primary)]',
};

export function Toast({ toast, onDismiss }: ToastProps) {
  // Re-arm the timer each time a new toast (new id) is shown.
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 3500);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          role="status"
          className={`pointer-events-none absolute bottom-6 left-1/2 z-50 flex max-w-md -translate-x-1/2 items-center gap-2 rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 text-xs font-medium shadow-lg ${TONE_STYLES[toast.tone]}`}
        >
          {toast.tone === 'info' ? (
            <Info className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{toast.message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
