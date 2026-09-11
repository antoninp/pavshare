import { describe, expect, it } from 'vitest';
import { parseBill, parseLongDate, parseSlashDate } from '../parseBill';
import { MERCURY_BILL, WATER_BILL, WATER_BILL_DOUBLED } from './fixtures';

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
      'Router instalment',
    ]);
    expect(bill.charges.map((c) => c.amountCents)).toEqual([88_802, 11_100, 1_000]);
  });

  it('keeps electricity to house A and shares the rest with B', () => {
    const [electricity, broadband, router] = bill.charges;
    expect(electricity!.suggestSharedWithB).toBe(false);
    expect(broadband!.suggestSharedWithB).toBe(true);
    expect(router!.suggestSharedWithB).toBe(true);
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

describe('water statement', () => {
  const bill = parseBill(WATER_BILL);

  it('identifies the supplier and invoice', () => {
    expect(bill.supplier).toBe('water-statement');
    expect(bill.supplierName).toBe('Example Property Services - Example Realty');
    expect(bill.reference).toBe('400001');
    expect(bill.dueDate).toBe('2026-09-02');
  });

  it('splits water and wastewater into their own lines', () => {
    expect(bill.charges.map((c) => c.label)).toEqual(['Water', 'Wastewater']);
    expect(bill.charges.map((c) => c.amountCents)).toEqual([18_204, 24_863]);
    expect(bill.charges.every((c) => c.suggestSharedWithB)).toBe(true);
  });

  it('keeps the volumes and rates for the record', () => {
    const [water, wastewater] = bill.charges;
    expect(water!.quantity).toBe(74);
    expect(water!.unit).toBe('kL');
    expect(water!.unitRateCents).toBe(246);
    expect(wastewater!.quantity).toBe(58.09);
    expect(wastewater!.unitRateCents).toBe(428);
  });

  it('reads the period even though it runs into the next value in the PDF', () => {
    expect(bill.charges[1]!.coversFrom).toBe('2026-07-17');
    expect(bill.charges[1]!.coversTo).toBe('2026-08-17');
    expect(bill.charges[1]!.daysCovered).toBe(32);
  });

  it('adds up to the invoice total', () => {
    expect(bill.statedTotalCents).toBe(43_067);
    expect(bill.charges.reduce((a, c) => a + c.amountCents, 0)).toBe(43_067);
    expect(bill.notes).toEqual([]);
  });

  it('reads only the top section, so the repeat underneath is not billed twice', () => {
    const doubled = parseBill(WATER_BILL_DOUBLED);
    expect(doubled.charges.map((c) => c.label)).toEqual(['Water', 'Wastewater']);
    expect(doubled.charges.reduce((a, c) => a + c.amountCents, 0)).toBe(43_067);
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
    expect(result.charges[0]!.amountCents).toBe(43_067);
    expect(result.charges[0]!.confidence).toBe('low');
    expect(result.notes.join(' ')).toMatch(/single charge/);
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
