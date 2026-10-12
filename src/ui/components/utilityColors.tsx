/** Colours people already read as the thing: power is yellow, water is blue. */

import type { ReactNode } from 'react';
import { inkOn, kindHex, type BillLook } from '../../domain/billKinds';
import type { BillIcon } from '../../domain/types';
import {
  BoltIcon,
  DocumentIcon,
  DropletIcon,
  FlameIcon,
  HouseIcon,
  RecycleIcon,
  WifiIcon,
} from './icons';

export const CATEGORY_COLORS: Array<{ match: RegExp; color: string }> = [
  { match: /electric|power/i, color: '#eda100' },
  { match: /water/i, color: '#2a78d6' },
  { match: /broadband|internet|fibre|wi-?fi/i, color: '#1baf7a' },
  { match: /router|router|modem/i, color: '#4a3aa7' },
  { match: /late\s*payment|\bfees?\b|penalt/i, color: '#eb6834' },
];

export const SPARE_COLORS = ['#e87ba4', '#008300', '#e34948'];
export const OTHER_COLOR = '#898781';

export function utilityColor(label: string): string {
  return CATEGORY_COLORS.find((c) => c.match.test(label))?.color ?? OTHER_COLOR;
}

export function Swatch({ color, className = '' }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 rounded-[3px] ${className.includes('size-') ? '' : 'size-2.5'} ${className}`}
      style={{ backgroundColor: color }}
    />
  );
}

const KIND_ICON_COMPONENTS: Record<BillIcon, (props: { className?: string; strokeWidth?: number }) => ReactNode> = {
  power: BoltIcon,
  water: DropletIcon,
  internet: WifiIcon,
  gas: FlameIcon,
  home: HouseIcon,
  rubbish: RecycleIcon,
  other: DocumentIcon,
};

export function KindIcon({ icon, className }: { icon: BillIcon; className?: string }) {
  const Drawn = KIND_ICON_COMPONENTS[icon] ?? DocumentIcon;
  return <Drawn className={className} strokeWidth={2} />;
}

export function BillMark({
  look,
  size = 'md',
  round = false,
  className = '',
}: {
  look: Pick<BillLook, 'color' | 'icon'>;
  size?: 'sm' | 'md' | 'lg';
  round?: boolean;
  className?: string;
}) {
  const hex = kindHex(look.color);
  const box = { sm: 'size-5', md: 'size-7', lg: 'size-9' }[size];
  const corner = round ? 'rounded-full' : { sm: 'rounded-[6px]', md: 'rounded-lg', lg: 'rounded-[10px]' }[size];
  const glyph = { sm: 'size-3.5', md: 'size-[18px]', lg: 'size-[22px]' }[size];
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center ${box} ${corner} ${
        inkOn(hex) === 'dark' ? 'text-night' : 'text-snow'
      } ${className}`}
      style={{ backgroundColor: hex }}
    >
      <KindIcon icon={look.icon} className={glyph} />
    </span>
  );
}
