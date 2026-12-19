import { describe, expect, it } from 'vitest';
import { READERS } from '../bills';
import { parseBill, suggestPeriod } from '../parseBill';

describe('the bill readers', () => {
  it('each have an id of their own and a word to name bills by', () => {
    const ids = READERS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('unknown');
    for (const reader of READERS) expect(reader.billWord.trim()).not.toBe('');
  });

  it('leave a bill none of them knows to the amounts on the page', () => {
    const bill = parseBill('Acme Gas Ltd\nInvoice date 3 March 2026\nGas supply $84.20\nTotal $84.20');
    expect(bill.supplier).toBe('unknown');
    expect(bill.charges.map((c) => c.amountCents)).toEqual([8_420]);
    expect(suggestPeriod(bill).label).toMatch(/^Bill [A-Z][a-z]+ \d{4}$/);
  });

  it("name a new bill after the reader's word", () => {
    const bill = parseBill('Watercare\nBalance of current charges $120.00\nInvoice date 9 April 2026');
    expect(bill.supplier).toBe('watercare');
    expect(suggestPeriod(bill).label).toBe('Water April 2026');
  });

  it('know a Mercury bill by its broadband plan when the logo is not in the picture', () => {
    expect(parseBill('FibreMax 1 Aug 2026 - 31 Aug 2026\n$111.00').supplier).toBe('mercury');
  });
});
