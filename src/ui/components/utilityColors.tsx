/** Colours people already read as the thing: power is yellow, water is blue. */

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

export function ChargeSwatches({ charges }: { charges: Array<{ label: string }> }) {
  const colors = [...new Set(charges.map((c) => utilityColor(c.label)))];
  if (colors.length === 0) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5" aria-hidden>
      {colors.map((color) => (
        <Swatch key={color} color={color} className="size-2" />
      ))}
    </span>
  );
}
