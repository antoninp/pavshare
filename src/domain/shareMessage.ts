/** The messages a manager sends to the group chat. */

import type { PeriodResult } from './calc';
import { formatMoney } from './money';
import type { House } from './types';

export interface HousePart {
  name: string;
  cents: number;
}

export function houseParts(result: PeriodResult, houses: House[]): HousePart[] {
  const totals = new Map<string, number>();
  for (const statement of result.statements) {
    totals.set(statement.houseId, (totals.get(statement.houseId) ?? 0) + statement.totalDueCents);
  }
  return houses
    .filter((house) => totals.has(house.id))
    .map((house) => ({ name: house.name, cents: totals.get(house.id)! }));
}

export function housesLabel(parts: HousePart[]): string {
  if (parts.length === 0) return '';
  const names = parts.map((p) => p.name);
  return parts.length === 1 ? `House ${names[0]}` : `Houses ${names.slice(0, -1).join(', ')} & ${names.at(-1)}`;
}

export function billMessage(input: {
  label: string;
  parts: HousePart[];
  totalCents: number;
  due?: string;
  symbol: string;
  url: string;
}): string {
  const { label, parts, totalCents, due, symbol, url } = input;
  const who = housesLabel(parts);
  const split =
    parts.length > 1
      ? ` (${parts.map((p) => `house ${p.name} ${formatMoney(p.cents, symbol)}`).join(' · ')})`
      : '';
  return (
    `${who ? `${who} — ` : ''}${label} is in: ${formatMoney(totalCents, symbol)}${split}` +
    `${due ? `, due ${due}` : ''}. Your share is in the app: ${url}`
  );
}

export function paidOnMessage(input: {
  label: string;
  parts: HousePart[];
  paidTo: string;
  amountCents: number;
  symbol: string;
  url: string;
}): string {
  const { label, parts, paidTo, amountCents, symbol, url } = input;
  const who = housesLabel(parts);
  return `${who ? `${who} — ` : ''}${label} has been paid to ${paidTo}: ${formatMoney(amountCents, symbol)}. Details in the app: ${url}`;
}
