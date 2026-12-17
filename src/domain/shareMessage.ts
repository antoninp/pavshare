/** The messages a manager sends to the group chat. */

import type { PeriodResult } from './calc';
import { formatMoney, type MoneyStyle } from './money';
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
  symbol: MoneyStyle;
  url: string;
}): string {
  const { label, parts, totalCents, due, symbol, url } = input;
  return (
    `${prefix(parts)}the ${label} bill is ${formatMoney(totalCents, symbol)}` +
    `${due ? `, due ${due}` : ''}. Your share is in the app: ${url}`
  );
}

export function paidOnMessage(input: {
  label: string;
  parts: HousePart[];
  paidTo: string;
  amountCents: number;
  symbol: MoneyStyle;
  url: string;
}): string {
  const { label, parts, paidTo, amountCents, symbol, url } = input;
  return (
    `${prefix(parts)}the ${label} bill (${formatMoney(amountCents, symbol)}) has been paid to ` +
    `${paidTo}. Details in the app: ${url}`
  );
}

function prefix(parts: HousePart[]): string {
  const who = housesLabel(parts);
  return who ? `${who}: ` : '';
}
