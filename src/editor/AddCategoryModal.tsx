import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { COLOR_TOKENS, isHexColor, toCssColor, type CustomIcon, type CustomIconLibrary } from '@/palette';
import { IconPicker } from './icons/IconPicker';

export interface AddCategoryPayload {
  label: string;
  icon: string;
  color: string;
}

interface AddCategoryModalProps {
  open: boolean;
  library: CustomIconLibrary;
  onAddCustomIcon: (icon: CustomIcon) => void;
  onClose: () => void;
  onConfirm: (payload: AddCategoryPayload) => void;
}

const DEFAULT_ICON = 'Folder';
const DEFAULT_COLOR = 'node-service';

export function AddCategoryModal({ open, library, onAddCustomIcon, onClose, onConfirm }: AddCategoryModalProps) {
  const [label, setLabel] = useState('');
  const [icon, setIcon] = useState(DEFAULT_ICON);
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [hexDraft, setHexDraft] = useState('');
  const [labelError, setLabelError] = useState<string | null>(null);
  const [colorError, setColorError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setLabel('');
      setIcon(DEFAULT_ICON);
      setColor(DEFAULT_COLOR);
      setHexDraft('');
      setLabelError(null);
      setColorError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const applyHex = () => {
    const value = hexDraft.trim();
    if (!value) return;
    if (!isHexColor(value)) {
      setColorError('Use a hex value such as #4f46e5.');
      return;
    }
    setColorError(null);
    setColor(value);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) {
      setLabelError('Enter a name for this category.');
      return;
    }
    onConfirm({ label: trimmed, icon, color });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-[10vh] backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Add category</h3>
                <p className="text-[11px] text-[var(--text-muted)]">A new root folder in the palette</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                title="Close"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-4">
              <div className="space-y-1.5">
                <Label htmlFor="category-name">Name</Label>
                <Input
                  id="category-name"
                  autoFocus
                  value={label}
                  onChange={(e) => {
                    setLabel(e.target.value);
                    if (labelError) setLabelError(null);
                  }}
                  placeholder="e.g. Payments"
                  className={labelError ? 'border-[var(--danger)] focus-visible:ring-[var(--danger)]' : ''}
                />
                {labelError && <p className="text-[11px] text-[var(--danger)]">{labelError}</p>}
              </div>

              <div className="space-y-1.5">
                <Label>Icon</Label>
                <IconPicker
                  value={icon}
                  onChange={setIcon}
                  library={library}
                  onAddCustomIcon={onAddCustomIcon}
                  color={toCssColor(color)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Color</Label>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_TOKENS.map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => {
                        setColor(token);
                        setColorError(null);
                      }}
                      title={token}
                      aria-label={token}
                      aria-pressed={color === token}
                      className={cn(
                        'h-6 w-6 cursor-pointer rounded-full ring-offset-2 ring-offset-[var(--surface)] transition-shadow',
                        color === token && 'ring-2 ring-[var(--text-primary)]',
                      )}
                      style={{ backgroundColor: `var(--${token})` }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={hexDraft}
                    onChange={(e) => setHexDraft(e.target.value)}
                    onBlur={applyHex}
                    placeholder="Custom hex, e.g. #4f46e5"
                    className="h-8 text-xs"
                  />
                </div>
                {colorError && <p className="text-[11px] text-[var(--danger)]">{colorError}</p>}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  Add category
                </Button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
