/** Turning the text of a bill into draft charges. */

import { parseAmount } from '../domain/money';
import { daysBetween } from '../domain/calc';

export type Supplier = 'mercury' | 'water-statement' | 'watercare' | 'unknown';

export interface ParsedCharge {
  label: string;
  amountCents: number;
  coversFrom?: string;
  coversTo?: string;
  daysCovered?: number;
  quantity?: number;
  unit?: string;
  unitRateCents?: number;
  suggestSharedWithB: boolean;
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

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function span(from?: string, to?: string): Pick<ParsedCharge, 'coversFrom' | 'coversTo' | 'daysCovered'> {
  if (!from || !to) return {};
  const days = daysBetween(from, to);
  return days > 0 ? { coversFrom: from, coversTo: to, daysCovered: days } : {};
}

export function parseBill(text: string): ParsedBill {
  const normalised = text.replace(/ /g, ' ');
  if (/mercury|ELECTRICITY\s*TOTAL|BROADBAND\s*TOTAL/i.test(normalised)) {
    return parseMercury(normalised);
  }
  if (/watercare/i.test(normalised)) return parseWatercare(normalised);
  if (/wastewater|tenancy\s+invoice|property\s+services/i.test(normalised)) {
    return parseWaterStatement(normalised);
  }
  return parseUnknown(normalised);
}

function parseMercury(text: string): ParsedBill {
  const notes: string[] = [];
  const charges: ParsedCharge[] = [];

  const power = sectionTotal(/ELECTRICITY/, /ELECTRICITY\s*TOTAL/i, text);
  const fibre = sectionTotal(/BROADBAND/, /BROADBAND\s*TOTAL/i, text);
  const electricity = power.cents ?? amountAfter(/^\s*Electricity\b/im, text);
  const broadband = fibre.cents ?? amountAfter(/^\s*Broadband\b/im, text);
  const otherStated = amountAfter(/OTHER\s*CHARGES\s*AND\s*CREDITS\s*TOTAL/i, text);
  const otherRows = otherStated == null ? otherChargeRows(text) : undefined;
  const other =
    otherStated ?? otherRows ?? amountAfter(/Other\s*Charges\s*and\s*Credits/i, text);

  const elecPeriod = /Billing\s*period\s*(\d{1,2}\s*\w+\s*\d{4})\s*[-–]\s*(\d{1,2}\s*\w+\s*\d{4})/i.exec(text);
  const bbPeriod = /(?:Fibre\w*|Broadband)\s+(\d{1,2}\s*\w+\s*\d{4})\s*[-–]\s*(\d{1,2}\s*\w+\s*\d{4})/i.exec(text);

  if (electricity != null) {
    charges.push({
      label: 'Electricity',
      amountCents: electricity,
      ...span(parseLongDate(elecPeriod?.[1] ?? ''), parseLongDate(elecPeriod?.[2] ?? '')),
      suggestSharedWithB: false,
      confidence: 'high',
    });
  } else {
    notes.push('No electricity total found — check the bill and add it by hand.');
  }

  if (broadband != null) {
    charges.push({
      label: 'Broadband',
      amountCents: broadband,
      ...span(parseLongDate(bbPeriod?.[1] ?? ''), parseLongDate(bbPeriod?.[2] ?? '')),
      suggestSharedWithB: true,
      confidence: 'high',
    });
  }

  if (other != null && other !== 0) {
    const lateFee = money(/Late\s*Payment\s*Fee[^\n]*?\$([\d,]+\.\d{2})\s*$/im, text);
    const rest = lateFee != null ? other - lateFee : other;

    if (rest !== 0) {
      const router = /router|cero|charged\s*=/i.test(text);
      charges.push({
        label: router ? 'Router' : 'Other charges and credits',
        amountCents: rest,
        ...(router ? span(parseLongDate(bbPeriod?.[1] ?? ''), parseLongDate(bbPeriod?.[2] ?? '')) : {}),
        suggestSharedWithB: true,
        confidence: 'high',
      });
    }

    if (lateFee != null && lateFee !== 0) {
      charges.push({
        label: 'Late payment fee',
        amountCents: lateFee,
        suggestSharedWithB: true,
        confidence: 'high',
      });
    }
  }

  const statedTotalCents =
    money(/Amount\s+due\s+by[^$]*\$([\d,]+\.\d{2})/i, text) ??
    money(/Amount\s+due\s+\$([\d,]+\.\d{2})/i, text) ??
    money(/Current\s+bill\s+\$([\d,]+\.\d{2})/i, text);

  for (const [what, section] of [
    ['electricity', power],
    ['broadband', fibre],
  ] as const) {
    if (section.misread != null) {
      notes.push(
        `The ${what} total read as ${fmt(section.misread)}, which is less than its own subtotal, so it has been rebuilt from the subtotal and GST. Check it against the bill.`,
      );
    } else if (section.rebuilt) {
      notes.push(
        `The ${what} total could not be read, so it has been rebuilt from the subtotal and GST. Check it against the bill.`,
      );
    }
  }
  if (otherRows != null) {
    notes.push(
      'The other charges total could not be read, so the rows above it have been added up. Check it against the bill.',
    );
  }

  const sum = charges.reduce((a, c) => a + c.amountCents, 0);
  if (statedTotalCents != null && sum !== statedTotalCents) {
    notes.push(
      `The lines add up to ${fmt(sum)} but the invoice says ${fmt(statedTotalCents)}. ` +
        'There may be an opening balance or a credit that is not part of this month.',
    );
  }

  return {
    supplier: 'mercury',
    supplierName: 'Mercury NZ',
    reference: first(/Tax\s+Invoice\s+(\d{6,})/i, text),
    issueDate: parseLongDate(first(/Tax\s+Invoice\s+Date\s+(\d{1,2}\s+\w+\s+\d{4})/i, text) ?? ''),
    dueDate:
      parseLongDate(first(/bill\s+due\s+(\d{1,2}\s+\w+\s+\d{4})/i, text) ?? '') ??
      parseLongDate(first(/Amount\s+due\s+by\s+(\d{1,2}\s+\w+\s+\d{4})/i, text) ?? ''),
    charges,
    statedTotalCents,
    notes,
  };
}

function parseWaterStatement(text: string): ParsedBill {
  const notes: string[] = [];

  const itemised = dedupe(readWaterLines(text));
  const covered = new Set(itemised.map(windowKey));
  const lines = [...itemised, ...dedupe(readWaterRatesLines(text)).filter((c) => !covered.has(windowKey(c)))];

  const windows = groupByWindow(lines);
  const current = windows[0] ?? [];

  for (const group of windows.slice(1)) {
    const when = group[0]?.coversFrom ? `${group[0]!.coversFrom} to ${group[0]!.coversTo}` : 'an earlier period';
    notes.push(
      `Also on this statement, from an earlier invoice: ${fmt(total(group))} covering ${when}. It is not included here — add it as its own bill if it is still owed.`,
    );
  }

  let charges = combineAsWater(current);

  const invoiceTotalCents = money(
    /^\$\s*([\d,]+\.\d{2})\s+\$\s*0\.00\s+\$\s*0\.00\s+\$\s*[\d,]+\.\d{2}\s*$/m,
    text,
  );

  const outstandingCents =
    money(/Total\s+Outstanding:?\s*\$\s*([\d,]+\.\d{2})/i, text) ??
    money(/Amount\s+Due:?\s*\$\s*([\d,]+\.\d{2})/i, text);

  if (charges.length === 0 && outstandingCents != null) {
    charges = [
      {
        label: 'Water',
        amountCents: outstandingCents,
        suggestSharedWithB: true,
        confidence: 'low',
      },
    ];
    notes.push(
      'Could not read the itemised lines, so this is the amount outstanding as one charge. Check it is only this month.',
    );
  }

  const statedTotalCents = invoiceTotalCents ?? (windows.length > 1 ? undefined : outstandingCents);
  const sum = total(charges);
  if (statedTotalCents != null && charges.length > 0 && sum !== statedTotalCents) {
    notes.push(`The lines add up to ${fmt(sum)} but the invoice total is ${fmt(statedTotalCents)}.`);
  }

  if (windows.length === 1 && outstandingCents != null && outstandingCents > sum) {
    notes.push(
      `The statement shows ${fmt(outstandingCents)} outstanding in total, more than this invoice — there may be an earlier invoice still unpaid.`,
    );
  }

  return {
    supplier: 'water-statement',
    supplierName: readWaterStatementName(text),
    reference: first(/Tax\s+Invoice\s+#:?\s*(\d+)/i, text) ?? first(/Invoice\s+#\s*(\d{4,})/i, text),
    issueDate: parseSlashDate(first(/Issued\s+On:?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i, text) ?? ''),
    dueDate:
      parseSlashDate(first(/Due\s+By:?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i, text) ?? '') ??
      parseSlashDate(first(/Due\s+Date:?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i, text) ?? ''),
    charges,
    statedTotalCents,
    notes,
  };
}

function parseWatercare(text: string): ParsedBill {
  const notes: string[] = [];
  const water = money(/Water\s+consumption[^\S\n]*\$[^\S\n]*([\d,]+\.\d{2})/i, text);
  const wastewater = money(/Wastewater\s+consumption[^\S\n]*\$[^\S\n]*([\d,]+\.\d{2})/i, text);
  const fixed = money(/Wastewater\s+fixed[^\S\n]*\$[^\S\n]*([\d,]+\.\d{2})/i, text);
  const parts = [water, wastewater, fixed].filter((c): c is number => c != null);

  const currentCents =
    money(/Balance\s+of\s+current\s+charges[^\S\n]*\$[^\S\n]*([\d,]+\.\d{2})/i, text) ??
    (parts.length > 0 ? parts.reduce((a, b) => a + b, 0) : undefined);

  const dueCents =
    money(/Total\s+amount\s+due[^\S\n]*\$[^\S\n]*([\d,]+\.\d{2})/i, text) ??
    money(/Total\s+due:?[^\S\n]*\$[^\S\n]*([\d,]+\.\d{2})/i, text);

  const from = parseShortDate(first(/Last\s+reading\s+(\d{1,2}-[A-Za-z]{3,9}-\d{2,4})/i, text) ?? '');
  const to = parseShortDate(first(/This\s+reading\s+(\d{1,2}-[A-Za-z]{3,9}-\d{2,4})/i, text) ?? '');
  const statedDays = Number(first(/Consumption\s+period\s+(\d+)\s+days?/i, text) ?? '');

  const headerDates = [...text.matchAll(/\b(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\b/g)].map(
    (m) => m[1]!,
  );

  const charges: ParsedCharge[] = [];
  if (currentCents != null && currentCents !== 0) {
    charges.push({
      label: 'Water',
      amountCents: currentCents,
      ...span(from, to),
      ...(Number.isFinite(statedDays) && statedDays > 0 ? { daysCovered: statedDays } : {}),
      suggestSharedWithB: true,
      confidence: 'high',
    });
  } else {
    notes.push('Could not read the current charges from this bill — add them by hand.');
  }

  if (dueCents != null && currentCents != null && dueCents !== currentCents) {
    notes.push(
      `The statement asks for ${fmt(dueCents)} in total, which includes a balance carried over. Only this month's ${fmt(currentCents)} is charged here.`,
    );
  }

  return {
    supplier: 'watercare',
    supplierName: 'Watercare',
    reference:
      first(/Account\s+number:?[^\S\n]*([\d-]{6,})/i, text) ?? first(/\b(\d{7}-\d{2})\b/, text),
    issueDate:
      parseLongDate(first(/Invoice\s+date:?[^\S\n]*(\d{1,2}\s+\w{3,9}\s+\d{4})/i, text) ?? '') ??
      parseLongDate(headerDates[0] ?? ''),
    dueDate:
      parseLongDate(first(/Due\s+date:?[^\S\n]*(\d{1,2}\s+\w{3,9}\s+\d{4})/i, text) ?? '') ??
      parseLongDate(headerDates[1] ?? ''),
    charges,
    statedTotalCents: currentCents,
    notes,
  };
}

export interface PeriodSuggestion {
  label: string;
  startDate: string;
  endDate: string;
  daysInPeriod: number;
  dueDate?: string;
  issueDate?: string;
}

export function suggestPeriod(bill: ParsedBill, locale = "en-NZ"): PeriodSuggestion {
  const dated = bill.charges.filter((c) => c.coversFrom && c.coversTo);
  const biggest = [...dated].sort((a, b) => b.amountCents - a.amountCents)[0];

  let startDate = biggest?.coversFrom;
  let endDate = biggest?.coversTo;

  if (!startDate || !endDate) {
    const anchor = bill.issueDate ?? bill.dueDate;
    const when = anchor ? new Date(`${anchor}T00:00:00Z`) : new Date();
    const year = when.getUTCFullYear();
    const month = when.getUTCMonth();
    startDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    endDate = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
  }

  return {
    label: `${supplierWord(bill)} ${monthAndYear(bill.issueDate ?? endDate, locale)}`.trim(),
    startDate,
    endDate,
    daysInPeriod: daysBetween(startDate, endDate),
    dueDate: bill.dueDate,
    issueDate: bill.issueDate,
  };
}

function supplierWord(bill: ParsedBill): string {
  if (bill.supplier === "mercury") return "Power";
  if (bill.supplier === "watercare" || bill.supplier === "water-statement") return "Water";
  if (bill.supplier === "unknown") return "Bill";
  return bill.supplierName.split(/s+/)[0] ?? "Bill";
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
      suggestSharedWithB: false,
      confidence: 'low' as const,
    })),
    notes: [
      unique.length
        ? 'This supplier is not recognised, so these are just the amounts found on the page. Keep the ones that are real charges, name them, and delete the rest.'
        : 'No amounts could be read from this file. Add the charges by hand.',
    ],
  };
}

function readWaterStatementName(text: string): string {
  const line = /^([^\n]*Property\s+Services[^\n]*)$/im.exec(text)?.[1];
  if (!line) return 'Water statement';
  return line.split(/\s+ABN\b|\s+Generated\s+on\b|\s{2,}/i)[0]!.trim() || 'Water statement';
}

function readWaterLines(text: string): ParsedCharge[] {
  const labelPattern =
    /(Wastewater|Water)\s+for\s+(\d{1,2}\/\d{1,2}\/\d{2,4})\s*[-–]\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/gi;
  const labels = [...text.matchAll(labelPattern)];

  return labels.flatMap((label, index) => {
    const from = (label.index ?? 0) + label[0].length;
    const to = labels[index + 1]?.index ?? text.length;
    const rest = text.slice(from, to);

    const priced = /\)\s*[-–]\s*\$\s*([\d,]+\.\d{2})/.exec(rest);
    if (!priced) return [];

    const measured = /\(\s*([\d.]+)\s*(kL|m3|L)?/.exec(rest);
    const rated = /\$\s*([\d.]+)\s*\/\s*(?:kL|m3|L)/.exec(rest);

    return [
      {
        label: /wastewater/i.test(label[1]!) ? 'Wastewater' : 'Water',
        amountCents: parseAmount(priced[1]!),
        ...span(parseSlashDate(label[2]!), parseSlashDate(label[3]!)),
        ...(measured ? { quantity: Number(measured[1]), unit: measured[2] ?? 'kL' } : {}),
        ...(rated ? { unitRateCents: Math.round(Number(rated[1]) * 100) } : {}),
        suggestSharedWithB: true,
        confidence: 'high' as const,
      },
    ];
  });
}

function readWaterRatesLines(text: string): ParsedCharge[] {
  const linePattern =
    /Water\s+Rates?\s+(\d{1,2}\/\d{1,2}\/\d{2,4})\s*[-–]\s*(\d{1,2}\/\d{1,2}\/\d{2,4})[^$\n]*\$\s*([\d,]+\.\d{2})/gi;

  return [...text.matchAll(linePattern)].map((match) => ({
    label: 'Water',
    amountCents: parseAmount(match[3]!),
    ...span(parseSlashDate(match[1]!), parseSlashDate(match[2]!)),
    suggestSharedWithB: true,
    confidence: 'high' as const,
  }));
}

function windowKey(charge: ParsedCharge): string {
  return `${charge.coversFrom ?? ''}|${charge.coversTo ?? ''}`;
}

function groupByWindow(charges: ParsedCharge[]): ParsedCharge[][] {
  const groups = new Map<string, ParsedCharge[]>();
  for (const charge of charges) {
    const key = windowKey(charge);
    groups.set(key, [...(groups.get(key) ?? []), charge]);
  }
  return [...groups.values()].sort(
    (a, b) => (b[0]?.coversTo ?? '').localeCompare(a[0]?.coversTo ?? ''),
  );
}

function total(charges: ParsedCharge[]): number {
  return charges.reduce((a, c) => a + c.amountCents, 0);
}

function combineAsWater(charges: ParsedCharge[]): ParsedCharge[] {
  if (charges.length === 0) return charges;
  const froms = charges.map((c) => c.coversFrom).filter((d): d is string => !!d).sort();
  const tos = charges.map((c) => c.coversTo).filter((d): d is string => !!d).sort();

  return [
    {
      label: 'Water',
      amountCents: total(charges),
      ...span(froms[0], tos[tos.length - 1]),
      suggestSharedWithB: true,
      confidence: charges.every((c) => c.confidence === 'high') ? 'high' : 'low',
    },
  ];
}

function dedupe(charges: ParsedCharge[]): ParsedCharge[] {
  const seen = new Set<string>();
  return charges.filter((c) => {
    const key = `${c.label}|${c.amountCents}|${c.coversFrom ?? ''}|${c.coversTo ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function first(pattern: RegExp, text: string): string | undefined {
  return pattern.exec(text)?.[1];
}

function sectionTotal(
  header: RegExp,
  label: RegExp,
  text: string,
): { cents?: number; misread?: number; rebuilt?: boolean } {
  const stated = amountAfter(label, text);
  const slice = sectionText(header, label, text);

  const subtotal = amountAfter(/Subtotal/i, slice);
  const gst = amountAfter(/GST/i, slice);
  const parts = subtotal != null && gst != null ? subtotal + gst : undefined;

  if (parts != null && subtotal != null && (stated == null || stated < subtotal)) {
    return { cents: parts, misread: stated, rebuilt: true };
  }
  return { cents: stated };
}

const MERCURY_SECTION = /\b(?:ELECTRICITY|BROADBAND|OTHER\s*CHARGES)\b/g;

function sectionText(header: RegExp, label: RegExp, text: string): string {
  const at = label.exec(text);
  if (at) {
    const before = text.slice(0, at.index);
    const opened = [...before.matchAll(new RegExp(header.source, 'gi'))];
    return opened.length ? before.slice(opened[opened.length - 1]!.index) : '';
  }

  const start = new RegExp(`\\b${header.source}\\b`).exec(text);
  if (!start) return '';
  const from = start.index + start[0].length;
  const next = new RegExp(MERCURY_SECTION.source, 'g');
  next.lastIndex = from;
  const end = next.exec(text);
  return text.slice(start.index, end ? end.index : undefined);
}

function otherChargeRows(text: string): number | undefined {
  const heading = /OTHER\s*CHARGES\s*AND\s*CREDITS/.exec(text);
  if (!heading) return undefined;

  let sum = 0;
  let rows = 0;
  for (const line of text.slice(heading.index + heading[0].length).split('\n')) {
    if (/TOTAL/.test(line) && /CHARGES/.test(line)) break;
    const row = /^\s*\d{1,2}\s*[A-Za-z]{3}\s*\d{2}\b.*?(-?)[$S]\s*([\d,]+\.\d{2})\s*$/.exec(line);
    if (!row) continue;
    const cents = parseAmount(row[2]!);
    sum += row[1] ? -cents : cents;
    rows++;
  }
  return rows > 0 ? sum : undefined;
}

function amountAfter(label: RegExp, text: string, within = 60): number | undefined {
  const found = label.exec(text);
  if (!found) return undefined;

  const from = found.index + found[0].length;
  const slice = text.slice(from, from + within);
  const amount = /[\$S]?\s*([\d,]+\.\d{2})/.exec(slice);
  return amount ? parseAmount(amount[1]!) : undefined;
}

function money(pattern: RegExp, text: string): number | undefined {
  const raw = first(pattern, text);
  return raw == null ? undefined : parseAmount(raw);
}

function fmt(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
