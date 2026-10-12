/** Kinds of bill. */

import { billKind, categoryOf } from './stats';
import type { BillColor, BillIcon, BillKind, BillPeriod } from './types';

export const KIND_COLORS: Array<{ id: BillColor; name: string; hex: string }> = [
  { id: 'yellow', name: 'Yellow', hex: '#eda100' },
  { id: 'blue', name: 'Blue', hex: '#2a78d6' },
  { id: 'green', name: 'Green', hex: '#1baf7a' },
  { id: 'violet', name: 'Violet', hex: '#4a3aa7' },
  { id: 'pink', name: 'Pink', hex: '#e87ba4' },
  { id: 'forest', name: 'Dark green', hex: '#008300' },
  { id: 'grey', name: 'Grey', hex: '#898781' },
];

export const KIND_ICONS: Array<{ id: BillIcon; name: string; color: BillColor }> = [
  { id: 'power', name: 'Power', color: 'yellow' },
  { id: 'water', name: 'Water', color: 'blue' },
  { id: 'internet', name: 'Internet', color: 'green' },
  { id: 'gas', name: 'Gas', color: 'pink' },
  { id: 'home', name: 'Rent or rates', color: 'violet' },
  { id: 'rubbish', name: 'Rubbish', color: 'forest' },
  { id: 'other', name: 'Something else', color: 'grey' },
];

export function kindHex(color: BillColor): string {
  return (KIND_COLORS.find((c) => c.id === color) ?? KIND_COLORS.at(-1)!).hex;
}

export function iconColor(icon: BillIcon): BillColor {
  return KIND_ICONS.find((i) => i.id === icon)?.color ?? 'grey';
}

export function iconOf(label: string): BillIcon {
  if (/electric|power/i.test(label)) return 'power';
  if (/water/i.test(label)) return 'water';
  if (/broadband|internet|fibre|wi-?fi|router|router|modem/i.test(label)) return 'internet';
  if (/\bgas\b/i.test(label)) return 'gas';
  if (/\brent\b|\brates\b/i.test(label)) return 'home';
  if (/rubbish|\bbins?\b|refuse/i.test(label)) return 'rubbish';
  return 'other';
}

export interface BillLook {
  kind: BillKind | null;
  color: BillColor;
  icon: BillIcon;
}

function biggestCharge(period: BillPeriod) {
  return period.charges.reduce<BillPeriod['charges'][number] | null>(
    (biggest, charge) => (!biggest || charge.amountCents > biggest.amountCents ? charge : biggest),
    null,
  );
}

export function nameOf(period: BillPeriod): string {
  const biggest = biggestCharge(period);
  return billKind(
    period.label,
    biggest ? { source: biggest.source, category: categoryOf(biggest.label) } : null,
  );
}

export function lookOf(period: BillPeriod): BillLook {
  const biggest = biggestCharge(period);
  const icon = biggest ? iconOf(biggest.label) : 'other';
  return { kind: null, color: iconColor(icon), icon };
}

function likeKey(period: BillPeriod): string {
  const houses = [...new Set(period.charges.flatMap((c) => c.houseIds))].sort().join('+');
  return `${nameOf(period).toLowerCase()}|${houses}`;
}

function namedLike(name: string, kinds: BillKind[]): BillKind | null {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return null;
  const exact = kinds.find((k) => k.name.trim().toLowerCase() === wanted);
  if (exact) return exact;
  return (
    kinds
      .filter((k) => {
        const start = k.name.trim().toLowerCase();
        return start !== '' && wanted.startsWith(start) && /^\W/.test(wanted.slice(start.length));
      })
      .sort((a, b) => b.name.trim().length - a.name.trim().length)[0] ?? null
  );
}

export function billLooks(periods: BillPeriod[], kinds: BillKind[] = []): Map<string, BillLook> {
  const byId = new Map(kinds.map((k) => [k.id, k]));
  const pickedOn = (period: BillPeriod) => (period.kindId ? byId.get(period.kindId) : undefined);

  const picked = new Map<string, { kind: BillKind; endDate: string }>();
  for (const period of periods) {
    const kind = pickedOn(period);
    if (!kind) continue;
    const key = likeKey(period);
    const held = picked.get(key);
    if (!held || period.endDate > held.endDate) picked.set(key, { kind, endDate: period.endDate });
  }

  return new Map(
    periods.map((period) => {
      const kind =
        pickedOn(period) ?? picked.get(likeKey(period))?.kind ?? namedLike(nameOf(period), kinds);
      return [period.id, kind ? { kind, color: kind.color, icon: kind.icon } : lookOf(period)];
    }),
  );
}

export function freshColor(icon: BillIcon, taken: Iterable<BillColor>): BillColor {
  const used = new Set(taken);
  const preferred = iconColor(icon);
  if (!used.has(preferred)) return preferred;
  return KIND_COLORS.find((c) => c.id !== 'grey' && !used.has(c.id))?.id ?? 'grey';
}

export interface KindSuggestion {
  name: string;
  icon: BillIcon;
  color: BillColor;
  bills: number;
}

export function suggestKinds(periods: BillPeriod[], kinds: BillKind[] = []): KindSuggestion[] {
  const looks = billLooks(periods, kinds);
  const groups = new Map<string, { name: string; newest: BillPeriod; bills: number }>();
  for (const period of periods) {
    if (looks.get(period.id)?.kind || period.charges.length === 0) continue;
    const name = nameOf(period).trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const group = groups.get(key);
    if (!group) groups.set(key, { name, newest: period, bills: 1 });
    else {
      group.bills++;
      if (period.endDate > group.newest.endDate) group.newest = period;
    }
  }

  const taken: BillColor[] = kinds.map((k) => k.color);
  return [...groups.values()]
    .sort((a, b) => b.bills - a.bills || a.name.localeCompare(b.name))
    .map((group) => {
      const icon = lookOf(group.newest).icon;
      const color = freshColor(icon, taken);
      taken.push(color);
      return { name: group.name, icon, color, bills: group.bills };
    });
}

export function inkOn(hex: string): 'dark' | 'light' {
  const luminance = (value: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const channel = parseInt(value.slice(i, i + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const surface = luminance(hex);
  const onWhite = 1.05 / (surface + 0.05);
  const onNavy = (surface + 0.05) / (luminance('#1e222d') + 0.05);
  return onNavy > onWhite ? 'dark' : 'light';
}
