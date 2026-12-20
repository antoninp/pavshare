import {
  type BillReader,
  first,
  fmt,
  money,
  type ParsedBill,
  type ParsedCharge,
  parseSlashDate,
  span,
  total,
} from './common';
import { parseAmount } from '../../domain/money';

export const waterStatement: BillReader = {
  id: 'water-statement',
  name: 'Water statement',
  billWord: 'Water',
  lines: ['Water'],
  recognises: (text) => /wastewater|tenancy\s+invoice|property\s+services/i.test(text),
  read: parseWaterStatement,
};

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
        suggestShared: true,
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
        suggestShared: true,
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
    suggestShared: true,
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

function combineAsWater(charges: ParsedCharge[]): ParsedCharge[] {
  if (charges.length === 0) return charges;
  const froms = charges.map((c) => c.coversFrom).filter((d): d is string => !!d).sort();
  const tos = charges.map((c) => c.coversTo).filter((d): d is string => !!d).sort();

  return [
    {
      label: 'Water',
      amountCents: total(charges),
      ...span(froms[0], tos[tos.length - 1]),
      suggestShared: true,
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
