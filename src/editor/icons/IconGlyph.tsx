import { Circle } from 'lucide-react';
import { customIconIdFromRef, isCustomIconRef, type CustomIconLibrary } from '@/palette';
import { getLucideIcon } from './iconLibrary';
import { MaskIcon } from './MaskIcon';

interface IconGlyphProps {
  /** Lucide icon name, or `custom:<iconId>`. */
  icon: string;
  color: string;
  library: CustomIconLibrary;
  className?: string;
}

/** Renders a palette icon reference: a Lucide component or a custom SVG mask. */
export function IconGlyph({ icon, color, library, className = 'h-4 w-4' }: IconGlyphProps) {
  if (isCustomIconRef(icon)) {
    const custom = library[customIconIdFromRef(icon)];
    if (custom) {
      return <MaskIcon svg={custom.svg} color={color} className={className} />;
    }
  } else {
    const Lucide = getLucideIcon(icon);
    if (Lucide) return <Lucide className={className} />;
  }
  // Missing icon: a neutral placeholder keeps the palette usable.
  return <Circle className={className} />;
}
