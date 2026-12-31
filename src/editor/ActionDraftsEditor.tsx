import { useRef, useState, type ChangeEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { CustomIcon, CustomIconLibrary } from '@/palette';
import type { ActionDraft, ActionDraftError } from './elementActions';
import { ActionIcon } from './icons/ActionIcon';
import { IconPicker } from './icons/IconPicker';

interface ActionDraftsEditorProps {
  drafts: ActionDraft[];
  errors: ReadonlyMap<number, ActionDraftError>;
  onChange: (drafts: ActionDraft[]) => void;
  /** True for gateways whose menu has a mode switch. */
  hasModeSwitch: boolean;
  library: CustomIconLibrary;
  onAddCustomIcon: (icon: CustomIcon) => void;
}

const ERROR_CLASS = 'border-[var(--danger)] focus-visible:ring-[var(--danger)]';

/** The Actions section of the Add element form. */
export function ActionDraftsEditor({ drafts, errors, onChange, hasModeSwitch, library, onAddCustomIcon }: ActionDraftsEditorProps) {
  const nextKey = useRef(1);
  /** Row whose icon picker is open. */
  const [picking, setPicking] = useState<number | null>(null);
  const [added, setAdded] = useState<number | null>(null);

  const update = (key: number, patch: Partial<ActionDraft>) =>
    onChange(drafts.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)));

  const add = () => {
    const key = nextKey.current++;
    setAdded(key);
    setPicking(null);
    onChange([...drafts, { key, label: '', id: '', icon: 'Rocket' }]);
  };

  return (
    <div role="group" aria-labelledby="element-actions-label" className="space-y-1.5">
      <Label id="element-actions-label">Actions (optional)</Label>
      <p className="text-[11px] text-[var(--text-secondary)]">
        Shown in the menu above the element.{' '}
        {hasModeSwitch ? 'Delete and the mode switch are always included.' : 'Delete is always included.'}
      </p>

      {drafts.map((draft, index) => {
        const error = errors.get(draft.key);
        const number = index + 1;
        const open = picking === draft.key;
        const fieldProps = (field: ActionDraftError['field']) => ({
          value: draft[field],
          onChange: (e: ChangeEvent<HTMLInputElement>) => update(draft.key, { [field]: e.target.value }),
          'aria-invalid': error?.field === field ? true : undefined,
        });
        return (
          <div key={draft.key} className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title="Choose an icon"
                aria-label={`Icon of action ${number}`}
                aria-expanded={open}
                onClick={() => setPicking(open ? null : draft.key)}
                className={cn(
                  'flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors',
                  open
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]',
                )}
              >
                <ActionIcon icon={draft.icon} library={library} className="h-4 w-4" />
              </button>
              <Input
                {...fieldProps('label')}
                autoFocus={added === draft.key}
                aria-label={`Label of action ${number}`}
                placeholder="Label"
                className={cn('min-w-0 flex-[3]', error?.field === 'label' && ERROR_CLASS)}
              />
              <Input
                {...fieldProps('id')}
                aria-label={`Id of action ${number}`}
                placeholder="Id (optional)"
                className={cn('min-w-0 flex-[2]', error?.field === 'id' && ERROR_CLASS)}
              />
              <button
                type="button"
                title="Remove action"
                aria-label={`Remove action ${number}`}
                onClick={() => onChange(drafts.filter((d) => d.key !== draft.key))}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {error && <p className="text-[11px] text-[var(--danger)]">{error.message}</p>}
            {open && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2">
                <IconPicker
                  withActionIcons
                  value={draft.icon}
                  onChange={(icon) => {
                    update(draft.key, { icon });
                    setPicking(null);
                  }}
                  library={library}
                  onAddCustomIcon={onAddCustomIcon}
                />
              </div>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={add}
        className="flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[var(--border-hover)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
      >
        <Plus className="h-3 w-3" />
        Add action
      </button>
    </div>
  );
}
