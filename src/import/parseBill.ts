/** Turning the text of a bill into draft charges. */

import { daysBetween } from '../domain/calc';
import { localDate } from '../domain/dates';
import { parseAmount } from '../domain/money';
import type { BillReader, ParsedBill } from './bills/common';
import { READERS } from './bills';

export {
  parseLongDate,
  parseShortDate,
  parseSlashDate,
  type BillReader,
  type ParsedBill,
  type ParsedCharge,
  type Supplier,
} from './bills/common';

export function parseBill(text: string): ParsedBill {
  const normalised = text.replace(/\u00a0/g, ' ');
  const reader = READERS.find((r) => r.recognises(normalised));
  return reader ? reader.read(normalised) : parseUnknown(normalised);
}

export interface PeriodSuggestion {
  label: string;
  startDate: string;
  endDate: string;
  daysInPeriod: number;
  dueDate?: string;
  issueDate?: string;
}

export function suggestPeriod(bill: ParsedBill, locale = "en-NZ", word = supplierWord(bill)): PeriodSuggestion {
  const dated = bill.charges.filter((c) => c.coversFrom && c.coversTo);
  const biggest = [...dated].sort((a, b) => b.amountCents - a.amountCents)[0];

  let startDate = biggest?.coversFrom;
  let endDate = biggest?.coversTo;

  if (!startDate || !endDate) {
    const anchor = bill.issueDate ?? bill.dueDate;
    const when = new Date(`${anchor ?? localDate()}T00:00:00Z`);
    const year = when.getUTCFullYear();
    const month = when.getUTCMonth();
    startDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    endDate = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
  }

  return {
    label: `${word} ${monthAndYear(bill.issueDate ?? endDate, locale)}`.trim(),
    startDate,
    endDate,
    daysInPeriod: daysBetween(startDate, endDate),
    dueDate: bill.dueDate,
    issueDate: bill.issueDate,
  };
}

export function readerOf(bill: ParsedBill): BillReader | undefined {
  return READERS.find((r) => r.id === bill.supplier);
}

function supplierWord(bill: ParsedBill): string {
  return READERS.find((r) => r.id === bill.supplier)?.billWord ?? 'Bill';
}

function monthAndYear(iso: string, locale: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });
}

function parseUnknown(text: string): ParsedBill {
  const amounts = [...text.matchAll(/\$\s?([\d,]+\.\d{2})/g)]
    .map((m) => parseAmount(m[1]!))
    .filter((cents) => cents > 0);

  const unique = [...new Set(amounts)].sort((a, b) => b - a).slice(0, 8);

  return {
    supplier: 'unknown',
    supplierName: 'Unrecognised bill',
    charges: unique.map((amountCents) => ({
      label: 'Charge',
      amountCents,
      suggestShared: false,
      confidence: 'low' as const,
    })),
    notes: [
      unique.length
        ? 'This supplier is not recognised, so these are just the amounts found on the page. Keep the ones that are real charges, name them, and delete the rest.'
        : 'No amounts could be read from this file. Add the charges by hand.',
    ],
  };
}
