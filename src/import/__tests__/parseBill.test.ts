import { describe, expect, it } from 'vitest';
import {
  parseBill,
  parseLongDate,
  parseShortDate,
  parseSlashDate,
  readerOf,
  suggestPeriod,
} from '../parseBill';
import {
  MERCURY_BILL,
  MERCURY_SCREENSHOT,
  MERCURY_SCREENSHOT_JULY,
  MERCURY_SCREENSHOT_JULY_FAINT,
  WATER_BILL,
  WATER_BILL_DOUBLED,
  WATER_BILL_RATES_LINE,
  WATER_BILL_COLUMNS,
  WATER_BILL_TWO_INVOICES,
  WATERCARE_BILL,
} from './fixtures';

describe('date readers', () => {
  it('reads the long form Mercury prints', () => {
    expect(parseLongDate('7 August 2026')).toBe('2026-08-07');
    expect(parseLongDate('5 Aug 2026')).toBe('2026-08-05');
    expect(parseLongDate('nonsense')).toBeUndefined();
  });

  it('reads day-first slashed dates, as used in New Zealand', () => {
    expect(parseSlashDate('2/09/2026')).toBe('2026-09-02');
    expect(parseSlashDate('17/7/2026')).toBe('2026-07-17');
    expect(parseSlashDate('32/1/2026')).toBeUndefined();
  });

  it('reads the two-digit meter-read dates Watercare prints', () => {
    expect(parseShortDate('17-Mar-26')).toBe('2026-03-17');
    expect(parseShortDate('18-Feb-2026')).toBe('2026-02-18');
    expect(parseShortDate('17/3/2026')).toBeUndefined();
  });
});

describe('Mercury power bill', () => {
  const bill = parseBill(MERCURY_BILL);

  it('identifies the supplier and invoice', () => {
    expect(bill.supplier).toBe('mercury');
    expect(bill.reference).toBe('5000000001');
    expect(bill.issueDate).toBe('2026-08-07');
    expect(bill.dueDate).toBe('2026-08-25');
  });

  it('finds all three charge lines', () => {
    expect(bill.charges.map((c) => c.label)).toEqual([
      'Electricity',
      'Broadband',
      'eero device',
    ]);
    expect(bill.charges.map((c) => c.amountCents)).toEqual([88_802, 11_100, 1_000]);
  });

  it('keeps electricity to house A and shares the rest with B', () => {
    const [electricity, broadband, eero] = bill.charges;
    expect(electricity!.suggestShared).toBe(false);
    expect(broadband!.suggestShared).toBe(true);
    expect(eero!.suggestShared).toBe(true);
  });

  it('picks up the different window each line covers', () => {
    const [electricity, broadband] = bill.charges;
    expect(electricity!.coversFrom).toBe('2026-07-08');
    expect(electricity!.coversTo).toBe('2026-08-05');
    expect(electricity!.daysCovered).toBe(29);

    expect(broadband!.coversFrom).toBe('2026-08-01');
    expect(broadband!.coversTo).toBe('2026-08-31');
    expect(broadband!.daysCovered).toBe(31);
  });

  it('reconciles against the invoice total without complaint', () => {
    expect(bill.statedTotalCents).toBe(100_902);
    expect(bill.charges.reduce((a, c) => a + c.amountCents, 0)).toBe(100_902);
    expect(bill.notes).toEqual([]);
  });

  it('takes the current bill, not the previous balance or a part-line', () => {
    const amounts = bill.charges.map((c) => c.amountCents);
    expect(amounts).not.toContain(93_714);
    expect(amounts).not.toContain(77_219);
    expect(amounts).not.toContain(70_433);
  });

  it('says so when the lines do not add up to the stated total', () => {
    const doctored = MERCURY_BILL.replace('ELECTRICITY TOTAL   $888.02', 'ELECTRICITY TOTAL   $800.02');
    const notes = parseBill(doctored).notes.join(' ');
    expect(notes).toMatch(/add up to \$921\.02 but the invoice says \$1009\.02/);
  });
});

describe('Mercury bill as a screenshot', () => {
  const bill = parseBill(MERCURY_SCREENSHOT);

  it('knows it is Mercury from its sections, with the name nowhere in the text', () => {
    expect(MERCURY_SCREENSHOT.toLowerCase()).not.toContain('mercury');
    expect(bill.supplier).toBe('mercury');
  });

  it('reads the totals off the pages that are in shot', () => {
    expect(bill.charges.map((c) => c.label)).toEqual([
      'Electricity',
      'Broadband',
      'eero device',
      'Late payment fee',
    ]);
    expect(bill.charges.map((c) => c.amountCents)).toEqual([78_353, 11_100, 1_000, 800]);
  });

  it('rebuilds the broadband total OCR destroyed, and says it did', () => {
    expect(bill.charges[1]!.amountCents).toBe(11_100);
    expect(bill.notes.join(' ')).toContain('broadband total read as $1.00');
  });

  it('splits the late payment fee out of the other charges total', () => {
    const other = bill.charges.filter((c) => c.label !== 'Electricity' && !c.label.startsWith('Broadband'));
    expect(other.reduce((a, c) => a + c.amountCents, 0)).toBe(1_800);
  });

  it('still finds the window each line covers', () => {
    expect(bill.charges[0]!.coversFrom).toBe('2026-05-09');
    expect(bill.charges[0]!.coversTo).toBe('2026-06-08');
    expect(bill.charges[1]!.coversFrom).toBe('2026-06-01');
  });

  it('names the period from the window, since page 1 is not in shot', () => {
    expect(suggestPeriod(bill).label).toBe('Mercury June 2026');
  });
});

describe('Mercury bill as a small forwarded screenshot', () => {
  const july = parseBill(MERCURY_SCREENSHOT_JULY);
  const faint = parseBill(MERCURY_SCREENSHOT_JULY_FAINT);

  it('reads the July bill once the picture has been cleaned up', () => {
    expect(july.supplier).toBe('mercury');
    expect(july.charges.map((c) => c.label)).toEqual([
      'Electricity',
      'Broadband',
      'eero device',
    ]);
    expect(july.charges.map((c) => c.amountCents)).toEqual([81_614, 11_100, 1_000]);
    expect(july.charges[0]!.coversFrom).toBe('2026-06-09');
    expect(july.charges[0]!.coversTo).toBe('2026-07-07');
    expect(july.charges[1]!.coversFrom).toBe('2026-07-01');
    expect(july.charges[1]!.coversTo).toBe('2026-07-31');
    expect(suggestPeriod(july).label).toBe('Mercury July 2026');
  });

  it('does not take the opening balance summary for a charge', () => {
    const amounts = july.charges.map((c) => c.amountCents);
    expect(amounts).not.toContain(149_004);
    expect(amounts).not.toContain(57_751);
    expect(amounts).not.toContain(91_253);
  });

  it('rebuilds totals that are missing altogether from the subtotal and GST', () => {
    expect(faint.charges.slice(0, 2).map((c) => c.amountCents)).toEqual([81_614, 11_100]);
    const notes = faint.notes.join(' ');
    expect(notes).toContain('electricity total could not be read');
    expect(notes).toContain('broadband total could not be read');
  });

  it('adds up the other charges row by row when their total is missing', () => {
    expect(faint.charges[2]).toMatchObject({ label: 'eero device', amountCents: 1_000 });
    expect(faint.notes.join(' ')).toContain('rows above it have been added up');
  });

  it('keeps a section to its own subtotal, not the next one along', () => {
    const cropped = MERCURY_SCREENSHOT_JULY_FAINT.replace('Subtotal $709.69', '').replace('GST $106.45', '');
    const bill = parseBill(cropped);
    expect(bill.charges.map((c) => c.label)).not.toContain('Electricity');
    expect(bill.charges.find((c) => c.label.startsWith('Broadband'))!.amountCents).toBe(11_100);
  });

  it('counts a credit in the rows as money off', () => {
    const credited = MERCURY_SCREENSHOT_JULY_FAINT.replace(
      /charged=50\.00\)\s*$/,
      'charged=50.00)\n11 Jul 26 Goodwill credit -$3.00',
    );
    expect(parseBill(credited).charges[2]!.amountCents).toBe(700);
  });
});

describe('Mercury bills that OCR has roughed up', () => {
  const roughed = (otherCharges: string) => `ELECTRICITY
Billing period 9 May 2026 - 8 Jun 2026
ELECTRICITY TOTAL
$783.53
BROADBAND
Broadband 1 Jun 2026 - 30 Jun 2026 $96.52
BROADBAND TOTAL S111.00
OTHER CHARGES AND CREDITS
${otherCharges}
OTHER CHARGES AND CREDITS TOTAL $18.00`;

  it('finds a total that landed on the line below its label', () => {
    const bill = parseBill(roughed('10 Jun 26 eero device $5.00 - $5.00'));
    expect(bill.charges[0]!.label).toBe('Electricity');
    expect(bill.charges[0]!.amountCents).toBe(78_353);
  });

  it('reads an S where the dollar sign should be', () => {
    const bill = parseBill(roughed('10 Jun 26 eero device $5.00 - $5.00'));
    expect(bill.charges[1]!.amountCents).toBe(11_100);
  });

  it('still knows the eero instalments when the word itself is mangled', () => {
    const bill = parseBill(roughed('10 Jun 26 eeto devlce (Balance to be charged=55.00) $5.00'));
    expect(bill.charges.map((c) => c.label)).toContain('eero device');
  });
});

describe('water statement', () => {
  const bill = parseBill(WATER_BILL);

  it('identifies the supplier and invoice', () => {
    expect(bill.supplier).toBe('water-statement');
    expect(bill.supplierName).toBe('Example Property Services - Example Realty');
    expect(bill.reference).toBe('400001');
    expect(bill.dueDate).toBe('2026-09-02');
  });

  it('adds water and wastewater together into one charge', () => {
    expect(bill.charges.map((c) => c.label)).toEqual(['Water']);
    expect(bill.charges[0]!.amountCents).toBe(43_067);
    expect(bill.charges[0]!.suggestShared).toBe(true);
    expect(bill.charges[0]!.quantity).toBeUndefined();
  });

  it('never mentions wastewater — the house pays one water bill', () => {
    expect(bill.notes.join(' ')).not.toMatch(/wastewater/i);
  });

  it('reads the period even though it runs into the next value in the PDF', () => {
    expect(bill.charges[0]!.coversFrom).toBe('2026-07-17');
    expect(bill.charges[0]!.coversTo).toBe('2026-08-17');
    expect(bill.charges[0]!.daysCovered).toBe(32);
  });

  it('adds up to the invoice total', () => {
    expect(bill.statedTotalCents).toBe(43_067);
    expect(bill.charges.reduce((a, c) => a + c.amountCents, 0)).toBe(43_067);
    expect(bill.notes.join(' ')).not.toMatch(/add up to/);
  });

  it('reads only the top section, so the repeat underneath is not billed twice', () => {
    const doubled = parseBill(WATER_BILL_DOUBLED);
    expect(doubled.charges.map((c) => c.label)).toEqual(['Water']);
    expect(doubled.charges[0]!.amountCents).toBe(43_067);
    expect(doubled.charges[0]!.coversFrom).toBe('2026-07-17');
  });

  it('never adds up to more than the invoice says', () => {
    const tableOnly = WATER_BILL_DOUBLED.slice(
      WATER_BILL_DOUBLED.indexOf('Payment Advice'),
    ).concat('\nTotal Outstanding:   $430.67\nWastewater\n');
    const bill = parseBill(tableOnly);
    expect(bill.charges.reduce((a, c) => a + c.amountCents, 0)).toBeLessThanOrEqual(43_067);
  });

  it('falls back to the total when a screenshot loses the itemised lines', () => {
    const partial = `Tenancy Invoice: Example Property Services
      Wastewater charges apply.
      Total Outstanding:   $430.67
      Due By:   2/09/2026`;
    const result = parseBill(partial);
    expect(result.charges).toHaveLength(1);
    expect(result.charges[0]!.label).toBe('Water');
    expect(result.charges[0]!.amountCents).toBe(43_067);
    expect(result.charges[0]!.confidence).toBe('low');
    expect(result.notes.join(' ')).toMatch(/amount outstanding as one charge/);
  });

  it('reads both lines when the amount columns interleave with the description', () => {
    const bill = parseBill(WATER_BILL_COLUMNS);
    expect(bill.charges).toHaveLength(1);
    expect(bill.charges[0]!.amountCents).toBe(33_129);
    expect(bill.charges[0]!.coversFrom).toBe('2026-05-18');
    expect(bill.charges[0]!.coversTo).toBe('2026-06-15');
    expect(bill.reference).toBe('400004');
    expect(bill.dueDate).toBe('2026-07-01');
    expect(bill.statedTotalCents).toBe(33_129);
    expect(bill.notes.join(' ')).not.toContain('add up to');
  });

  it('bills only the newest invoice when older ones are still outstanding', () => {
    const bill = parseBill(WATER_BILL_TWO_INVOICES);
    expect(bill.charges).toHaveLength(1);
    expect(bill.charges[0]!.amountCents).toBe(40_191);
    expect(bill.charges[0]!.coversFrom).toBe('2026-06-15');
    expect(bill.charges[0]!.coversTo).toBe('2026-07-17');
    expect(bill.reference).toBe('400002');
    expect(bill.dueDate).toBe('2026-07-31');
  });

  it('says what it left behind, rather than silently dropping it', () => {
    const notes = parseBill(WATER_BILL_TWO_INVOICES).notes.join(' ');
    expect(notes).toMatch(/earlier invoice: \$396\.47/);
    expect(notes).toMatch(/2026-04-18 to 2026-05-18/);
  });

  it('takes the total from the invoice, not from the running balance', () => {
    expect(parseBill(WATER_BILL_TWO_INVOICES).statedTotalCents).toBe(40_191);
  });

  it('counts a month invoiced twice — itemised and as "Water Rates" — once', () => {
    const bill = parseBill(WATER_BILL_RATES_LINE);
    expect(bill.charges).toHaveLength(1);
    expect(bill.charges[0]!.amountCents).toBe(46_709);
    expect(bill.charges[0]!.coversFrom).toBe('2026-03-17');
    expect(bill.notes.join(' ')).toContain('$934.18 outstanding in total');
  });
});

describe('Watercare bill', () => {
  const bill = parseBill(WATERCARE_BILL);

  it('is recognised as Watercare, not as a water statement', () => {
    expect(bill.supplier).toBe('watercare');
    expect(bill.supplierName).toBe('Watercare');
    expect(bill.reference).toBe('1234567-01');
    expect(bill.dueDate).toBe('2026-04-07');
  });

  it('adds water, wastewater and the fixed charge into one Water charge', () => {
    expect(bill.charges).toHaveLength(1);
    expect(bill.charges[0]!.label).toBe('Water');
    expect(bill.charges[0]!.amountCents).toBe(33_412);
    expect(bill.charges[0]!.suggestShared).toBe(true);
    expect(bill.notes.join(' ')).not.toMatch(/wastewater/i);
  });

  it('ignores the opening balance and the payments against it', () => {
    const amounts = bill.charges.map((c) => c.amountCents);
    expect(amounts).not.toContain(25_722);
    expect(bill.statedTotalCents).toBe(33_412);
  });

  it('takes the window from the meter reads, and the days Watercare states', () => {
    expect(bill.charges[0]!.coversFrom).toBe('2026-02-18');
    expect(bill.charges[0]!.coversTo).toBe('2026-03-17');
    expect(bill.charges[0]!.daysCovered).toBe(27);
  });
});

describe('unrecognised bills', () => {
  it('offers the amounts it can see rather than giving up', () => {
    const bill = parseBill('Some other utility\nTotal $54.20\nGST $7.07\nTotal $54.20');
    expect(bill.supplier).toBe('unknown');
    expect(bill.charges.map((c) => c.amountCents)).toEqual([5_420, 707]);
    expect(bill.charges.every((c) => c.confidence === 'low')).toBe(true);
  });

  it('says plainly when there is nothing to read', () => {
    const bill = parseBill('a scanned page with no numbers');
    expect(bill.charges).toEqual([]);
    expect(bill.notes.join(' ')).toMatch(/by hand/);
  });
});

describe('the period a bill belongs to', () => {
  it('names a Mercury bill by its invoice month and dates it by the power window', () => {
    const suggestion = suggestPeriod(parseBill(MERCURY_BILL));
    expect(suggestion.label).toBe('Mercury August 2026');
    expect(suggestion.startDate).toBe('2026-07-08');
    expect(suggestion.endDate).toBe('2026-08-05');
    expect(suggestion.daysInPeriod).toBe(29);
    expect(suggestion.dueDate).toBe('2026-08-25');
  });

  it("names a bill in the household's word when it has one", () => {
    expect(suggestPeriod(parseBill(MERCURY_BILL), 'en-NZ', 'Power').label).toBe('Power August 2026');
  });

  it('says what each reader is called and every line it can write', () => {
    const bill = parseBill(MERCURY_BILL);
    const reader = readerOf(bill)!;
    expect(reader.name).toBe('Mercury');
    for (const charge of bill.charges) expect(reader.lines).toContain(charge.label);
    expect(readerOf(parseBill('nothing a reader knows'))).toBeUndefined();
  });

  it('calls both water suppliers "Water", so the house sees one kind of bill', () => {
    expect(suggestPeriod(parseBill(WATER_BILL)).label).toBe('Water August 2026');
    expect(suggestPeriod(parseBill(WATERCARE_BILL)).label).toBe('Water March 2026');
  });

  it('dates a water bill by the window it covers, not by when it arrived', () => {
    const suggestion = suggestPeriod(parseBill(WATER_BILL_TWO_INVOICES));
    expect(suggestion.label).toBe('Water July 2026');
    expect(suggestion.startDate).toBe('2026-06-15');
    expect(suggestion.endDate).toBe('2026-07-17');
    expect(suggestion.dueDate).toBe('2026-07-31');
  });

  it('reads the invoice date off every supplier', () => {
    expect(suggestPeriod(parseBill(MERCURY_BILL)).issueDate).toBe('2026-08-07');
    expect(suggestPeriod(parseBill(WATER_BILL)).issueDate).toBe('2026-08-24');
    expect(suggestPeriod(parseBill(WATERCARE_BILL)).issueDate).toBe('2026-03-17');
  });

  it('falls back to a whole calendar month when nothing is dated', () => {
    const suggestion = suggestPeriod(parseBill('Some other utility. Total $54.20'));
    expect(suggestion.label.startsWith('Bill ')).toBe(true);
    expect(suggestion.endDate > suggestion.startDate).toBe(true);
  });
});
