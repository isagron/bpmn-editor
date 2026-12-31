import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Upload } from 'lucide-react';
import {
  ACTION_ICON_NAMES,
  checkCustomIconFile,
  checkCustomIconSvg,
  createCustomIconId,
  customIconRef,
  customIconIdFromRef,
  isCustomIconRef,
  PALETTE_ICON_NAMES,
  type CustomIcon,
  type CustomIconLibrary,
} from '@/palette';
import { cn } from '@/lib/utils';
import { ActionIcon } from './ActionIcon';
import { getLucideIcon } from './iconLibrary';
import { MaskIcon } from './MaskIcon';

interface IconPickerProps {
  /** Selected icon reference: a Lucide name or `custom:<id>`. */
  value: string;
  onChange: (ref: string) => void;
  library: CustomIconLibrary;
  onAddCustomIcon: (icon: CustomIcon) => void;
  /** CSS color used for custom icons and the selection preview. */
  color?: string;
  /** Lists the icons for host actions before the palette icons. */
  withActionIcons?: boolean;
}

function IconButton({
  selected,
  title,
  onClick,
  children,
}: {
  selected: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={selected}
      className={cn(
        'flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-[var(--text-secondary)] transition-colors',
        selected
          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]',
      )}
    >
      {children}
    </button>
  );
}

/**
 * Picks a Lucide icon or a custom SVG. The Upload control adds an SVG to the shared library
 * after the same checks as the palette (SVG only, 20 KB maximum, no scripts).
 */
export function IconPicker({ value, onChange, library, onAddCustomIcon, color = 'var(--text-secondary)', withActionIcons = false }: IconPickerProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const customIcons = Object.values(library);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const fileCheck = checkCustomIconFile(file);
    if (!fileCheck.ok) {
      setUploadError(fileCheck.reason);
      return;
    }
    const svg = await file.text();
    const svgCheck = checkCustomIconSvg(svg);
    if (!svgCheck.ok) {
      setUploadError(svgCheck.reason);
      return;
    }

    const id = createCustomIconId(file.name, Object.keys(library));
    onAddCustomIcon({ id, name: file.name.replace(/\.svg$/i, ''), svg });
    onChange(customIconRef(id));
    setUploadError(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
        {withActionIcons &&
          ACTION_ICON_NAMES.map((name) => (
            <IconButton key={name} title={name} selected={value === name} onClick={() => onChange(name)}>
              <ActionIcon icon={name} library={library} className="h-4 w-4" />
            </IconButton>
          ))}
        {PALETTE_ICON_NAMES.map((name) => {
          if (withActionIcons && (ACTION_ICON_NAMES as readonly string[]).includes(name)) return null;
          const Icon = getLucideIcon(name);
          if (!Icon) return null;
          return (
            <IconButton key={name} title={name} selected={value === name} onClick={() => onChange(name)}>
              <Icon className="h-4 w-4" />
            </IconButton>
          );
        })}
      </div>

      {customIcons.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {customIcons.map((icon) => (
            <IconButton
              key={icon.id}
              title={icon.name}
              selected={isCustomIconRef(value) && customIconIdFromRef(value) === icon.id}
              onClick={() => onChange(customIconRef(icon.id))}
            >
              <MaskIcon svg={icon.svg} color={color} className="h-4 w-4" />
            </IconButton>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          accept=".svg,image/svg+xml"
          className="hidden"
          onChange={handleFile}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[var(--border-hover)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          <Upload className="h-3 w-3" />
          Upload icon
        </button>
        <span className="text-[10px] text-[var(--text-muted)]">SVG, up to 20 KB</span>
      </div>
      {uploadError && <p className="text-[11px] text-[var(--danger)]">{uploadError}</p>}
    </div>
  );
}
