import {
  amountAfter,
  type BillReader,
  first,
  fmt,
  money,
  type ParsedBill,
  type ParsedCharge,
  parseLongDate,
  span,
} from './common';
import { parseAmount } from '../../domain/money';

export const mercury: BillReader = {
  id: 'mercury',
  name: 'Mercury',
  billWord: 'Mercury',
  lines: ['Electricity', 'Broadband', 'eero device', 'Other charges and credits', 'Late payment fee'],
  recognises: (text) => /mercury|ELECTRICITY\s*TOTAL|BROADBAND\s*TOTAL|FibreMax/i.test(text),
  read: parseMercury,
};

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
      suggestShared: false,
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
      suggestShared: true,
      confidence: 'high',
    });
  }

  if (other != null && other !== 0) {
    const lateFee = money(/Late\s*Payment\s*Fee[^\n]*?\$([\d,]+\.\d{2})\s*$/im, text);
    const rest = lateFee != null ? other - lateFee : other;

    if (rest !== 0) {
      charges.push({
        label: /eero|cero|charged\s*=/i.test(text)
          ? 'eero device'
          : 'Other charges and credits',
        amountCents: rest,
        suggestShared: true,
        confidence: 'high',
      });
    }

    if (lateFee != null && lateFee !== 0) {
      charges.push({
        label: 'Late payment fee',
        amountCents: lateFee,
        suggestShared: true,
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
