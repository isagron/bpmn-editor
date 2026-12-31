import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useEditorKeyDown } from './keyboardScope';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { hasGatewayMode, type BpmnNodeType } from '@/model';
import { defaultIconForNodeType, type CustomIcon, type CustomIconLibrary, type ElementAction } from '@/palette';
import { ActionDraftsEditor } from './ActionDraftsEditor';
import { checkActionDrafts, draftsToActions, type ActionDraft } from './elementActions';
import { ELEMENT_TYPE_OPTIONS } from './elementTypes';
import { IconPicker } from './icons/IconPicker';

export interface AddElementPayload {
  name: string;
  type: BpmnNodeType;
  /** Lucide icon name or `custom:<id>`. */
  icon: string;
  /** Host identifier. Omitted when the field is left empty. */
  hostRef?: string;
  /** Custom actions for the element's menu. Omitted when there are none. */
  actions?: ElementAction[];
}

interface AddElementModalProps {
  open: boolean;
  /** Name of the folder the element is added to. */
  folderLabel: string;
  /** Type preselected when the dialog opens. */
  defaultType?: BpmnNodeType;
  library: CustomIconLibrary;
  /** Host identifiers already used in the palette. A new element cannot reuse one. */
  existingHostRefs: Set<string>;
  onAddCustomIcon: (icon: CustomIcon) => void;
  onClose: () => void;
  onConfirm: (payload: AddElementPayload) => void;
}

const FALLBACK_TYPE: BpmnNodeType = 'serviceTask';

export function AddElementModal({
  open,
  folderLabel,
  defaultType,
  library,
  existingHostRefs,
  onAddCustomIcon,
  onClose,
  onConfirm,
}: AddElementModalProps) {
  const [name, setName] = useState('');
  const [selectedType, setSelectedType] = useState<BpmnNodeType>(defaultType ?? FALLBACK_TYPE);
  const [icon, setIcon] = useState<string>(defaultIconForNodeType(defaultType ?? FALLBACK_TYPE));
  // Once the user picks an icon, changing the type no longer changes it.
  const [iconTouched, setIconTouched] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [hostRef, setHostRef] = useState('');
  const [hostRefError, setHostRefError] = useState<string | null>(null);
  const [actions, setActions] = useState<ActionDraft[]>([]);
  // Action errors appear on the first submit and then follow the edits.
  const [showActionErrors, setShowActionErrors] = useState(false);

  useEffect(() => {
    if (open) {
      const type = defaultType ?? FALLBACK_TYPE;
      setName('');
      setSelectedType(type);
      setIcon(defaultIconForNodeType(type));
      setIconTouched(false);
      setNameError(null);
      setHostRef('');
      setHostRefError(null);
      setActions([]);
      setShowActionErrors(false);
    }
  }, [open, defaultType]);

  const overlayRef = useRef<HTMLDivElement>(null);
  useEditorKeyDown(overlayRef, open, (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  });

  const selectedOption = ELEMENT_TYPE_OPTIONS.find((o) => o.type === selectedType);

  const handleTypeChange = (type: BpmnNodeType) => {
    setSelectedType(type);
    if (!iconTouched) setIcon(defaultIconForNodeType(type));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const trimmedHostRef = hostRef.trim();
    const nextNameError = trimmed ? null : 'Enter a name for this element.';
    let nextHostRefError: string | null = null;
    if (trimmedHostRef && existingHostRefs.has(trimmedHostRef)) {
      nextHostRefError = `"${trimmedHostRef}" is already used by another palette element.`;
    } else if (!trimmedHostRef && actions.length > 0) {
      nextHostRefError = 'Enter a host identifier to give this element actions.';
    }
    if (nextNameError || nextHostRefError || checkActionDrafts(actions).size > 0) {
      setNameError(nextNameError);
      setHostRefError(nextHostRefError);
      setShowActionErrors(true);
      // The error may be outside the visible part of the form.
      const form = e.currentTarget;
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    onConfirm({
      name: trimmed,
      type: selectedType,
      icon,
      ...(trimmedHostRef ? { hostRef: trimmedHostRef } : {}),
      ...(actions.length > 0 ? { actions: draftsToActions(actions) } : {}),
    });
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
          ref={overlayRef}
          onClick={onClose}
          className="absolute inset-0 z-50 flex items-start justify-center bg-black/40 pt-[10cqh] backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80cqh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Add element</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Adds to <span className="font-medium text-[var(--text-secondary)]">{folderLabel}</span>. Nothing is placed on the canvas.
                </p>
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
                <Label htmlFor="element-name">Name</Label>
                <Input
                  id="element-name"
                  autoFocus
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="e.g. Approve Request"
                  aria-invalid={nameError ? true : undefined}
                  className={nameError ? 'border-[var(--danger)] focus-visible:ring-[var(--danger)]' : ''}
                />
                {nameError && <p className="text-[11px] text-[var(--danger)]">{nameError}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="element-type">BPMN type</Label>
                <select
                  id="element-type"
                  value={selectedType}
                  onChange={(e) => handleTypeChange(e.target.value as BpmnNodeType)}
                  className="h-9 w-full cursor-pointer rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
                >
                  {ELEMENT_TYPE_OPTIONS.map((option) => (
                    <option key={option.type} value={option.type}>
                      {option.label} ({option.bpmnTag})
                    </option>
                  ))}
                </select>
                {selectedOption && (
                  <p className="text-[11px] text-[var(--text-secondary)]">{selectedOption.description}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="element-host-ref">Host identifier{actions.length > 0 ? '' : ' (optional)'}</Label>
                <Input
                  id="element-host-ref"
                  value={hostRef}
                  onChange={(e) => {
                    setHostRef(e.target.value);
                    if (hostRefError) setHostRefError(null);
                  }}
                  placeholder="e.g. payments.charge.v1"
                  aria-invalid={hostRefError ? true : undefined}
                  className={hostRefError ? 'border-[var(--danger)] focus-visible:ring-[var(--danger)]' : ''}
                />
                {hostRefError ? (
                  <p className="text-[11px] text-[var(--danger)]">{hostRefError}</p>
                ) : (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Tells the host application what this element represents.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Icon</Label>
                <IconPicker
                  value={icon}
                  onChange={(ref) => {
                    setIcon(ref);
                    setIconTouched(true);
                  }}
                  library={library}
                  onAddCustomIcon={onAddCustomIcon}
                />
              </div>

              <ActionDraftsEditor
                drafts={actions}
                errors={showActionErrors ? checkActionDrafts(actions) : new Map()}
                onChange={(next) => {
                  setActions(next);
                  if (next.length === 0 && !hostRef.trim()) setHostRefError(null);
                }}
                hasModeSwitch={hasGatewayMode(selectedType)}
                library={library}
                onAddCustomIcon={onAddCustomIcon}
              />

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  Add element
                </Button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
