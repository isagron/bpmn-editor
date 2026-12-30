import {
  Archive,
  Check,
  CircleHelp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  History,
  Info,
  Link,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Share2,
  Star,
  Trash2,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { customIconIdFromRef, isCustomIconRef, type CustomIconLibrary } from '@/palette';
import { isActionIconName, isInlineSvg, type ActionIconName } from '../hostActions';
import { getLucideIcon } from './iconLibrary';
import { MaskIcon } from './MaskIcon';

const ACTION_ICONS: Record<ActionIconName, LucideIcon> = {
  Save,
  Plus,
  Pencil,
  Trash2,
  Copy,
  RefreshCw,
  Download,
  Upload,
  Rocket,
  Share2,
  Info,
  Eye,
  ExternalLink,
  Link,
  Search,
  History,
  Check,
  CircleHelp,
  Star,
  Archive,
};

interface ActionIconProps {
  icon?: string;
  library: CustomIconLibrary;
  className?: string;
}

/** Renders a host action's icon in the surrounding text color, or nothing when there is none. */
export function ActionIcon({ icon, library, className = 'h-3.5 w-3.5 shrink-0' }: ActionIconProps) {
  if (!icon) return null;
  if (isInlineSvg(icon)) return <MaskIcon svg={icon} color="currentColor" className={className} />;
  if (isCustomIconRef(icon)) {
    const custom = library[customIconIdFromRef(icon)];
    return custom ? <MaskIcon svg={custom.svg} color="currentColor" className={className} /> : null;
  }
  const Lucide = isActionIconName(icon) ? ACTION_ICONS[icon] : getLucideIcon(icon);
  return Lucide ? <Lucide className={className} aria-hidden="true" /> : null;
}
