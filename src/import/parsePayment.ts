/** Reading a bank's payment receipt. */

import { parseAmount } from '../domain/money';
import { parseLongDate } from './parseBill';

export interface ParsedPayment {
  amountCents?: number;
  paidOn?: string;
  reference?: string;
}

const DOLLARS = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})(?!\d)/;

const BARE = /(?:^|\s)(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})(?!\d)/;

const MAX_CENTS = 10_000_000;

export function parsePayment(text: string): ParsedPayment {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const result: ParsedPayment = {};
  const amountCents = findAmount(lines);
  if (amountCents !== undefined) result.amountCents = amountCents;
  const paidOn = findDate(lines);
  if (paidOn) result.paidOn = paidOn;
  const reference = findReference(lines);
  if (reference) result.reference = reference;
  return result;
}

function findAmount(lines: string[]): number | undefined {
  for (let i = 0; i < lines.length; i++) {
    const labelled = /^amount\b:?\s*(.*)$/i.exec(lines[i]!);
    if (!labelled) continue;
    const sameLine = moneyIn(labelled[1]!, true);
    if (sameLine !== undefined) return sameLine;
    const next = lines[i + 1];
    if (next !== undefined) {
      const below = moneyIn(next, true);
      if (below !== undefined) return below;
    }
  }
  for (const line of lines) {
    const found = moneyIn(line, false);
    if (found !== undefined) return found;
  }
  return undefined;
}

function moneyIn(text: string, labelled: boolean): number | undefined {
  const match = DOLLARS.exec(text) ?? (labelled ? BARE.exec(text) : null);
  if (!match) return undefined;
  const cents = parseAmount(`${match[1]!.replace(/,/g, '')}.${match[2]}`);
  return cents > 0 && cents < MAX_CENTS ? cents : undefined;
}

const DATE_LABEL = /^(?:payment date|transaction date|date|when)\b:?\s*(.*)$/i;

function findDate(lines: string[]): string | undefined {
  for (let i = 0; i < lines.length; i++) {
    const labelled = DATE_LABEL.exec(lines[i]!);
    if (!labelled) continue;
    const found = dateIn(labelled[1]!) ?? dateIn(lines[i + 1] ?? '');
    if (found) return found;
  }
  for (const line of lines) {
    const found = dateIn(line);
    if (found) return found;
  }
  return undefined;
}

function dateIn(text: string): string | undefined {
  const iso = parseLongDate(text);
  if (!iso) return undefined;
  const [year, month, day] = iso.split('-').map(Number) as [number, number, number];
  if (year < 2000 || year > 2099) return undefined;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return undefined;
  return iso;
}

const REFERENCE_LABEL = /^(their statement|their reference|particulars|code|reference)\b:?\s*(.*)$/i;

const CLEAN_VALUE = /^[\p{L}\p{N}][\p{L}\p{N} &'+./-]{0,39}$/u;

function findReference(lines: string[]): string | undefined {
  const values: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const labelled = REFERENCE_LABEL.exec(lines[i]!);
    if (!labelled) continue;
    let value = labelled[2]!.trim();
    if (!value) {
      const next = lines[i + 1] ?? '';
      if (REFERENCE_LABEL.test(next)) continue;
      value = next;
    }
    if (CLEAN_VALUE.test(value) && !values.some((v) => v.toLowerCase() === value.toLowerCase())) {
      values.push(value);
    }
  }
  return values.length > 0 ? values.join(' · ') : undefined;
}
