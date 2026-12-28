import { useMemo, type CSSProperties } from 'react';
import { svgToMaskUrl } from '@/palette/customIcons';
import { cn } from '@/lib/utils';

interface MaskIconProps {
  /** SVG text. It is used only inside a CSS mask URL and is never inserted as markup (R3.5b). */
  svg: string;
  /** CSS color that fills the icon. */
  color: string;
  className?: string;
}

/**
 * Renders a custom SVG as a CSS mask filled with `color`. The SVG reaches the browser only
 * as a `url()` for `mask-image`, so scripts and event handlers in it never run.
 */
export function MaskIcon({ svg, color, className }: MaskIconProps) {
  const maskUrl = useMemo(() => svgToMaskUrl(svg), [svg]);

  const style: CSSProperties = {
    backgroundColor: color,
    maskImage: maskUrl,
    WebkitMaskImage: maskUrl,
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    maskPosition: 'center',
    WebkitMaskPosition: 'center',
    maskSize: 'contain',
    WebkitMaskSize: 'contain',
  };

  return <span aria-hidden="true" className={cn('inline-block shrink-0', className)} style={style} />;
}
