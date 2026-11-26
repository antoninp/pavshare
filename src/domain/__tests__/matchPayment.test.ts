import { describe, expect, it } from 'vitest';
import { differenceFrom, fitsWithin, matchPayment, splitAcross, type MatchBill } from '../matchPayment';

const water: MatchBill = { periodId: 'water-oct', label: 'Water October 2026', owedCents: 5_019, publishedOn: '2026-10-20' };
const power: MatchBill = { periodId: 'merc-oct', label: 'Power October 2026', owedCents: 11_890, publishedOn: '2026-10-12' };
const twin: MatchBill = { ...water, periodId: 'water-sep', label: 'Water September 2026', publishedOn: '2026-09-20' };

describe('matchPayment', () => {
  it('says nothing when it fits the picked bill, rounding included', () => {
    for (const cents of [5_020, 5_100, 5_000]) {
      expect(matchPayment({ amountCents: cents, pickedId: 'water-oct', bills: [water, power] })).toEqual({ kind: 'fits' });
    }
  });

  it('suggests the other bill a swapped screenshot fits', () => {
    expect(matchPayment({ amountCents: 5_100, pickedId: 'merc-oct', bills: [water, power] })).toEqual({
      kind: 'other',
      periodId: 'water-oct',
    });
  });

  it('offers both bills for one transfer that covers them', () => {
    expect(matchPayment({ amountCents: 17_000, pickedId: 'merc-oct', bills: [water, power] })).toEqual({
      kind: 'several',
      periodIds: ['merc-oct', 'water-oct'],
    });
  });

  it('fits nothing far from every bill and every sum', () => {
    expect(matchPayment({ amountCents: 7_000, pickedId: 'water-oct', bills: [water, power] })).toEqual({ kind: 'none' });
  });

  it('suggests nothing for no amount, as when a screenshot could not be read', () => {
    expect(matchPayment({ amountCents: 0, pickedId: 'water-oct', bills: [water, power] })).toEqual({ kind: 'none' });
  });

  it('lets the picked bill win a tie, and asks when it is not in it', () => {
    expect(matchPayment({ amountCents: 5_019, pickedId: 'water-oct', bills: [twin, water, power] })).toEqual({ kind: 'fits' });
    expect(matchPayment({ amountCents: 5_019, pickedId: 'merc-oct', bills: [twin, water, power] })).toEqual({
      kind: 'which',
      periodIds: ['water-sep', 'water-oct'],
    });
  });

  it('breaks a tie with the reference, then the date', () => {
    expect(
      matchPayment({ amountCents: 5_019, pickedId: 'merc-oct', bills: [twin, water, power], reference: 'water sept' }),
    ).toEqual({ kind: 'other', periodId: 'water-sep' });
    expect(
      matchPayment({ amountCents: 5_019, pickedId: 'merc-oct', bills: [twin, water, power], paidOn: '2026-10-01' }),
    ).toEqual({ kind: 'other', periodId: 'water-sep' });
  });

  it('gives each bill its share and the rounding to the picked one', () => {
    expect(splitAcross(17_000, [power, water], 'merc-oct')).toEqual([
      { periodId: 'merc-oct', amountCents: 11_981 },
      { periodId: 'water-oct', amountCents: 5_019 },
    ]);
  });

  it('puts the difference on the newest when the picked bill is not one of them', () => {
    expect(splitAcross(16_900, [water, power], 'gas-oct')).toEqual([
      { periodId: 'merc-oct', amountCents: 11_890 },
      { periodId: 'water-oct', amountCents: 5_010 },
    ]);
  });

  it('says how far an amount is from a target', () => {
    expect(differenceFrom(7_000, 5_019)).toEqual({ kind: 'over', cents: 1_981 });
    expect(differenceFrom(3_519, 5_019)).toEqual({ kind: 'short', cents: 1_500 });
    expect(differenceFrom(5_019, 5_019)).toEqual({ kind: 'exact', cents: 0 });
  });

  it('scales what fits with the bill: $2 or 2%', () => {
    expect(fitsWithin(5_000)).toBe(200);
    expect(fitsWithin(30_000)).toBe(600);
  });
});
