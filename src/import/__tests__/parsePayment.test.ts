import { describe, expect, it } from 'vitest';
import { parsePayment } from '../parsePayment';
import {
  ANZ_DARK,
  ANZ_HEADING_LOST,
  ANZ_LIGHT,
  ANZ_NOISY_LABEL,
  ASB_APP,
  ASB_TRANSACTION,
  ASB_WEB,
  BNZ,
  KIWIBANK,
  KIWIBANK_GARBLED,
  KIWIBANK_INLINE,
} from './receipts';

describe('parsePayment', () => {
  it('reads every bank the household uses', () => {
    expect(parsePayment(ANZ_LIGHT)).toEqual({
      amountCents: 33129,
      paidOn: '2026-07-09',
      reference: 'Water',
    });
    expect(parsePayment(ANZ_DARK)).toEqual({
      amountCents: 750,
      paidOn: '2026-07-17',
      reference: 'Shared · Broadband',
    });
    expect(parsePayment(BNZ)).toEqual({
      amountCents: 5360,
      paidOn: '2026-08-12',
      reference: 'Kim & Lee · Contribution',
    });
    expect(parsePayment(KIWIBANK)).toEqual({
      amountCents: 15966,
      paidOn: '2026-06-26',
      reference: 'power · June26 · SamAlex',
    });
    expect(parsePayment(KIWIBANK_INLINE)).toEqual({
      amountCents: 100,
      paidOn: '2026-07-17',
      reference: 'Broadband · 01/07-31/07 · Rowan',
    });
    expect(parsePayment(ASB_WEB)).toEqual({
      amountCents: 5742,
      paidOn: '2026-09-03',
      reference: '12Example Way ContriWater',
    });
    expect(parsePayment(ASB_APP)).toEqual({
      amountCents: 16400,
      paidOn: '2026-07-22',
      reference: 'lee kim lee kim bills',
    });
    expect(parsePayment(ASB_TRANSACTION)).toEqual({
      amountCents: 16596,
      paidOn: '2026-09-21',
      reference: 'landlord bill',
    });
  });

  it('leaves the amount out rather than guess, when the heading was not read', () => {
    const parsed = parsePayment(ANZ_HEADING_LOST);
    expect(parsed.amountCents).toBeUndefined();
    expect(parsed.paidOn).toBe('2026-07-09');
  });

  it('does not turn a garbled amount into a number', () => {
    const parsed = parsePayment(KIWIBANK_GARBLED);
    expect(parsed.amountCents).toBeUndefined();
    expect(parsed.paidOn).toBe('2026-08-24');
  });

  it('never reads an account number, a time or a code as money', () => {
    const text = [
      'From',
      '02-1234-5678901-000',
      'Wed 12 Aug 2026, 7:47 PM',
      'Code 01/07-31/07',
      'Code Ending 17/07',
      'Reference 5000000002',
    ].join('\n');
    expect(parsePayment(text).amountCents).toBeUndefined();
  });

  it('reads thousands, and an amount with nothing but its label to go on', () => {
    expect(parsePayment('$1,009.02\nMon 24 Aug 2026').amountCents).toBe(100902);
    expect(parsePayment('Amount\n164.00').amountCents).toBe(16400);
    expect(parsePayment('Fees\n164.00').amountCents).toBeUndefined();
  });

  it('only takes a date that exists', () => {
    expect(parsePayment('Date 31 Sep 2026').paidOn).toBeUndefined();
    expect(parsePayment('Date 12 Aug 1999').paidOn).toBeUndefined();
    expect(parsePayment('Reference:\nAugust 2026').paidOn).toBeUndefined();
  });

  it('keeps references clean', () => {
    expect(parsePayment(KIWIBANK).reference).not.toContain('Particulars');
    expect(parsePayment(ANZ_NOISY_LABEL)).toEqual({
      amountCents: 807,
      paidOn: '2026-09-18',
      reference: 'Power · Rowan',
    });
    expect(parsePayment(ASB_WEB).reference).toBe('12Example Way ContriWater');
  });

  it('finds nothing in a picture that is not a receipt', () => {
    expect(parsePayment('')).toEqual({});
    expect(parsePayment('A photo of a cat\nwith no words of note')).toEqual({});
  });
});
