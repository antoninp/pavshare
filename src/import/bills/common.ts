/** What every bill reader shares. */

import { daysBetween } from '../../domain/calc';
import { parseAmount } from '../../domain/money';

export type Supplier = string;

export interface ParsedCharge {
  label: string;
  amountCents: number;
  coversFrom?: string;
  coversTo?: string;
  daysCovered?: number;
  quantity?: number;
  unit?: string;
  unitRateCents?: number;
  suggestShared: boolean;
  confidence: 'high' | 'low';
}

export interface ParsedBill {
  supplier: Supplier;
  supplierName: string;
  reference?: string;
  issueDate?: string;
  dueDate?: string;
  charges: ParsedCharge[];
  statedTotalCents?: number;
  notes: string[];
}

export interface BillReader {
  id: string;
  name: string;
  billWord: string;
  lines: readonly string[];
  recognises(text: string): boolean;
  read(text: string): ParsedBill;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export function parseLongDate(input: string): string | undefined {
  const match = /(\d{1,2})\s*([A-Za-z]{3,9})\.?\s*(\d{4})/.exec(input);
  if (!match) return undefined;
  const month = MONTHS[match[2]!.slice(0, 3).toLowerCase()];
  if (!month) return undefined;
  return iso(Number(match[3]), month, Number(match[1]));
}

export function parseShortDate(input: string): string | undefined {
  const match = /(\d{1,2})-([A-Za-z]{3,9})-(\d{2,4})/.exec(input);
  if (!match) return undefined;
  const month = MONTHS[match[2]!.slice(0, 3).toLowerCase()];
  if (!month) return undefined;
  const year = match[3]!.length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  return iso(year, month, Number(match[1]));
}

export function parseSlashDate(input: string): string | undefined {
  const match = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(input);
  if (!match) return undefined;
  const year = Number(match[3]!.length === 2 ? `20${match[3]}` : match[3]);
  const month = Number(match[2]);
  const day = Number(match[1]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  return iso(year, month, day);
}

export function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function span(from?: string, to?: string): Pick<ParsedCharge, 'coversFrom' | 'coversTo' | 'daysCovered'> {
  if (!from || !to) return {};
  const days = daysBetween(from, to);
  return days > 0 ? { coversFrom: from, coversTo: to, daysCovered: days } : {};
}

export function first(pattern: RegExp, text: string): string | undefined {
  return pattern.exec(text)?.[1];
}

export function amountAfter(label: RegExp, text: string, within = 60): number | undefined {
  const found = label.exec(text);
  if (!found) return undefined;

  const from = found.index + found[0].length;
  const slice = text.slice(from, from + within);
  const amount = /[\$S]?\s*([\d,]+\.\d{2})/.exec(slice);
  return amount ? parseAmount(amount[1]!) : undefined;
}

export function money(pattern: RegExp, text: string): number | undefined {
  const raw = first(pattern, text);
  return raw == null ? undefined : parseAmount(raw);
}

export function fmt(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function total(charges: ParsedCharge[]): number {
  return charges.reduce((a, c) => a + c.amountCents, 0);
}
