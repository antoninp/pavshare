import {
  type BillReader,
  first,
  fmt,
  money,
  type ParsedBill,
  type ParsedCharge,
  parseLongDate,
  parseShortDate,
  span,
} from './common';

export const watercare: BillReader = {
  id: 'watercare',
  name: 'Watercare',
  billWord: 'Water',
  lines: ['Water'],
  recognises: (text) => /watercare/i.test(text),
  read: parseWatercare,
};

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
      suggestShared: true,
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
