import { describe, expect, it } from 'vitest';
import type { RoomStatement } from '../calc';
import type { BillPeriod } from '../types';
import { billsToMatch, differenceFrom, landlordBillsToMatch, fitsWithin, matchPayment, partsFor, paymentsForParts, splitAcross, type Match, type MatchBill } from '../matchPayment';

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

  it('turns the choice made in the dialog into what is saved on each bill', () => {
    const bills = [power, water];
    expect(partsFor({ kind: 'fits' }, null, 5_100, bills, 'water-oct')).toEqual([{ periodId: 'water-oct', amountCents: 5_100 }]);
    const other: Match = { kind: 'other', periodId: 'water-oct' };
    expect(partsFor(other, null, 5_100, bills, 'merc-oct')).toEqual([{ periodId: 'water-oct', amountCents: 5_100 }]);
    expect(partsFor(other, 'picked', 5_100, bills, 'merc-oct')).toEqual([{ periodId: 'merc-oct', amountCents: 5_100 }]);
    const several: Match = { kind: 'several', periodIds: ['merc-oct', 'water-oct'] };
    expect(partsFor(several, null, 17_000, bills, 'merc-oct')).toEqual(splitAcross(17_000, bills, 'merc-oct'));
    expect(partsFor(several, 'picked', 17_000, bills, 'merc-oct')).toEqual([{ periodId: 'merc-oct', amountCents: 17_000 }]);
    const which: Match = { kind: 'which', periodIds: ['water-sep', 'water-oct'] };
    expect(partsFor(which, null, 5_019, [twin, ...bills], 'merc-oct')).toBeNull();
    expect(partsFor(which, 'water-sep', 5_019, [twin, ...bills], 'merc-oct')).toEqual([{ periodId: 'water-sep', amountCents: 5_019 }]);
  });

  it('scales what fits with the bill: $2 or 2%', () => {
    expect(fitsWithin(5_000)).toBe(200);
    expect(fitsWithin(30_000)).toBe(600);
  });
});

describe('billsToMatch', () => {
  const period = (id: string, over: Partial<BillPeriod> = {}): BillPeriod => ({
    id,
    label: id,
    startDate: '2026-10-01',
    endDate: '2026-10-31',
    daysInPeriod: 31,
    status: 'published',
    charges: [],
    occupancy: {},
    collectorUid: 'ruby',
    publishedAt: '2026-10-20T08:00:00Z',
    createdAt: '',
    updatedAt: '',
    ...over,
  });
  const owing = (balanceCents: number, settled = false) => ({ balanceCents, settled }) as RoomStatement;

  it("offers the same collector's bills still owing, and the one picked", () => {
    const picked = period('water-oct');
    const bills = [
      { period: picked, statement: owing(0, true) },
      { period: period('merc-oct'), statement: owing(11_890) },
      { period: period('merc-sep'), statement: owing(0, true) },
      { period: period('wren-oct', { collectorUid: 'wren' }), statement: owing(5_019) },
    ];
    expect(billsToMatch(picked, bills)).toEqual([
      { periodId: 'water-oct', label: 'water-oct', owedCents: 0, publishedOn: '2026-10-20' },
      { periodId: 'merc-oct', label: 'merc-oct', owedCents: 11_890, publishedOn: '2026-10-20' },
    ]);
  });

  it('dates a bill by the day it went out here, like the payment it is matched with', () => {
    const zoneBefore = process.env.TZ;
    process.env.TZ = 'Pacific/Auckland';
    try {
      const picked = period('merc-nov', { publishedAt: '2026-11-30T19:30:00.000Z' });
      const [bill] = billsToMatch(picked, [{ period: picked, statement: owing(11_890) }]);
      expect(bill!.publishedOn).toBe('2026-12-01');
      expect(matchPayment({ amountCents: 11_890, bills: [bill!], pickedId: 'merc-nov', paidOn: '2026-11-30' }).kind).toBe('none');
    } finally {
      if (zoneBefore === undefined) delete process.env.TZ;
      else process.env.TZ = zoneBefore;
    }
  });
});

describe('paymentsForParts', () => {
  const base = { roomId: 'otis', paidOn: '2026-10-25', status: 'claimed' as const, recordedBy: 'otis', recordedAt: 'now' };
  let n = 0;
  const newId = () => `id-${++n}`;

  it('makes one plain payment for one bill', () => {
    expect(paymentsForParts([{ periodId: 'water-oct', amountCents: 5_019 }], base, newId)).toEqual([
      { ...base, id: 'id-1', periodId: 'water-oct', amountCents: 5_019 },
    ]);
  });

  it('ties the payments of one transfer together, with its whole amount', () => {
    const saved = paymentsForParts(
      [{ periodId: 'merc-oct', amountCents: 11_981 }, { periodId: 'water-oct', amountCents: 5_019 }],
      base,
      newId,
    );
    expect(saved.map((p) => [p.periodId, p.amountCents, p.transferCents])).toEqual([
      ['merc-oct', 11_981, 17_000],
      ['water-oct', 5_019, 17_000],
    ]);
    expect(saved[0]!.transferId).toBeTruthy();
    expect(saved[1]!.transferId).toBe(saved[0]!.transferId);
    expect(saved[0]!.id).not.toBe(saved[1]!.id);
  });
});

describe('landlordBillsToMatch', () => {
  const period = (id: string, over: Partial<BillPeriod> = {}): BillPeriod => ({
    id,
    label: id,
    startDate: '2026-10-01',
    endDate: '2026-10-31',
    daysInPeriod: 31,
    status: 'published',
    charges: [],
    occupancy: {},
    collectorUid: 'ruby',
    publishedAt: '2026-10-20T08:00:00Z',
    createdAt: '',
    updatedAt: '',
    ...over,
  });
  const paidOn = { paidTo: 'Example Property', amountCents: 1, paidOn: '2026-10-01', recordedBy: 'ruby', recordedAt: '' };

  it("offers the collector's bills not yet paid on, at what the house owes on each", () => {
    const picked = period('water-oct');
    const periods = [picked, period('merc-oct'), period('merc-sep', { settlement: paidOn }), period('wren-oct', { collectorUid: 'wren' })];
    const collectible: Record<string, number> = { 'water-oct': 34_200, 'merc-oct': 100_800, 'merc-sep': 108_400, 'wren-oct': 9_900 };
    expect(landlordBillsToMatch(picked, periods, (p) => collectible[p.id] ?? 0).map((b) => [b.periodId, b.owedCents])).toEqual([
      ['water-oct', 34_200],
      ['merc-oct', 100_800],
    ]);
  });
});
