import { describe, expect, it } from 'vitest';
import type { RoomStatement } from '../calc';
import { applyMixup, canFixMixup, findMixups, mixupBillsFor, previewMixup, type Mixup, type MixupBill } from '../mixups';
import type { BillPeriod, Payment } from '../types';

const bills: MixupBill[] = [
  { periodId: 'merc-oct', label: 'Power October 2026', dueCents: 11_890, collectorKey: 'ruby', settled: false, publishedOn: '2026-10-12' },
  { periodId: 'water-oct', label: 'Water October 2026', dueCents: 5_019, collectorKey: 'ruby', settled: false, publishedOn: '2026-10-20' },
  { periodId: 'wren-oct', label: 'Power October 2026', dueCents: 5_019, collectorKey: 'wren', settled: false, publishedOn: '2026-10-14' },
];

function pay(over: Partial<Payment>): Payment {
  return {
    id: 'a',
    periodId: 'merc-oct',
    roomId: 'otis',
    amountCents: 1_000,
    paidOn: '2026-10-25',
    status: 'claimed',
    recordedBy: 'otis',
    recordedAt: '2026-10-25T09:00:00Z',
    ...over,
  };
}

describe('findMixups', () => {
  it("finds two screenshots on each other's bills", () => {
    const onPower = pay({ id: 'a', periodId: 'merc-oct', amountCents: 5_100 });
    const onWater = pay({ id: 'b', periodId: 'water-oct', amountCents: 11_890 });
    expect(findMixups(bills, [onPower, onWater])).toEqual([
      { kind: 'swap', periodIds: ['merc-oct', 'water-oct'], payments: [onPower, onWater] },
    ]);
  });

  it('finds one transfer for two bills recorded on one', () => {
    const both = pay({ id: 'a', periodId: 'merc-oct', amountCents: 17_000 });
    expect(findMixups(bills, [both])).toEqual([
      {
        kind: 'split',
        periodIds: ['merc-oct', 'water-oct'],
        payment: both,
        parts: [
          { periodId: 'merc-oct', amountCents: 11_981 },
          { periodId: 'water-oct', amountCents: 5_019 },
        ],
      },
    ]);
  });

  it('finds a payment on a bill already paid that fits one still owing', () => {
    const first = pay({ id: 'a', periodId: 'merc-oct', amountCents: 11_890 });
    const again = pay({ id: 'b', periodId: 'merc-oct', amountCents: 5_019 });
    expect(findMixups(bills, [first, again])).toEqual([
      { kind: 'move', periodIds: ['merc-oct', 'water-oct'], payment: again, toPeriodId: 'water-oct' },
    ]);
  });

  it('leaves alone what already adds up, other collectors, and payments that never arrived', () => {
    expect(
      findMixups(bills, [pay({ periodId: 'merc-oct', amountCents: 11_890 }), pay({ id: 'b', periodId: 'water-oct', amountCents: 5_020 })]),
    ).toEqual([]);
    expect(findMixups(bills, [pay({ periodId: 'wren-oct', amountCents: 11_890 })])).toEqual([]);
    expect(
      findMixups(bills, [pay({ periodId: 'merc-oct', amountCents: 5_100, status: 'rejected' })]),
    ).toEqual([]);
  });
});

describe('applyMixup', () => {
  let n = 0;
  const newId = () => `new-${++n}`;

  it('exchanges the bills of a swap', () => {
    const onPower = pay({ id: 'a', periodId: 'merc-oct', amountCents: 5_100 });
    const onWater = pay({ id: 'b', periodId: 'water-oct', amountCents: 11_890 });
    const [swap] = findMixups(bills, [onPower, onWater]);
    expect(applyMixup(swap!, newId)).toEqual([
      { ...onPower, periodId: 'water-oct' },
      { ...onWater, periodId: 'merc-oct' },
    ]);
  });

  it('keeps the payment on its own bill for its part, and adds one for the rest, tied together', () => {
    const both = pay({ id: 'a', periodId: 'merc-oct', amountCents: 17_000 });
    const [split] = findMixups(bills, [both]);
    const saved = applyMixup(split!, newId);
    expect(saved).toHaveLength(2);
    const transferId = saved[0]!.transferId;
    expect(transferId).toBeTruthy();
    expect(saved[0]).toEqual({ ...both, amountCents: 11_981, transferId, transferCents: 17_000 });
    expect(saved[1]).toMatchObject({
      periodId: 'water-oct',
      amountCents: 5_019,
      roomId: 'otis',
      status: 'claimed',
      recordedBy: 'otis',
      transferId,
      transferCents: 17_000,
    });
    expect(saved[1]!.id).not.toBe('a');
  });

  it('moves a payment', () => {
    const again = pay({ id: 'b', periodId: 'merc-oct', amountCents: 5_019 });
    const move: Mixup = { kind: 'move', periodIds: ['merc-oct', 'water-oct'], payment: again, toPeriodId: 'water-oct' };
    expect(applyMixup(move, newId)).toEqual([{ ...again, periodId: 'water-oct' }]);
  });
});

describe('canFixMixup', () => {
  it('lets the room fix only its own unchecked payments; whoever runs the bills, any', () => {
    const managerRecorded = pay({ id: 'b', recordedBy: 'ruby', status: 'confirmed' });
    const swap: Mixup = { kind: 'swap', periodIds: ['merc-oct', 'water-oct'], payments: [pay({}), managerRecorded] };
    expect(canFixMixup(swap, { uid: 'otis', runsBills: false })).toBe(false);
    expect(canFixMixup(swap, { uid: 'ruby', runsBills: true })).toBe(true);
    const own: Mixup = { kind: 'move', periodIds: ['merc-oct', 'water-oct'], payment: pay({}), toPeriodId: 'water-oct' };
    expect(canFixMixup(own, { uid: 'otis', runsBills: false })).toBe(true);
  });
});

describe('mixupBillsFor', () => {
  it("reads a room's bills as what it pays on each, by collector", () => {
    const period = { id: 'water-oct', label: 'Water October 2026', status: 'published', collectorUid: 'ruby', publishedAt: '2026-10-20T08:00:00Z' } as BillPeriod;
    const draft = { ...period, id: 'draft', status: 'draft' } as BillPeriod;
    const anyone = { ...period, id: 'old', collectorUid: undefined } as BillPeriod;
    const statement = { totalDueCents: 6_000, keptCents: 1_000, settled: false } as RoomStatement;
    expect(mixupBillsFor([{ period, statement }, { period: draft, statement }, { period: anyone, statement }])).toEqual([
      { periodId: 'water-oct', label: 'Water October 2026', dueCents: 5_000, collectorKey: 'ruby', settled: false, publishedOn: '2026-10-20' },
      { periodId: 'old', label: 'Water October 2026', dueCents: 5_000, collectorKey: '', settled: false, publishedOn: '2026-10-20' },
    ]);
  });
});

describe('previewMixup', () => {
  it('lists what each bill gets from a split', () => {
    const both = pay({ id: 'a', periodId: 'merc-oct', amountCents: 17_000 });
    const [mixup] = findMixups(bills, [both]);
    expect(previewMixup(mixup!)).toEqual([
      { periodId: 'merc-oct', amountCents: 11_981 },
      { periodId: 'water-oct', amountCents: 5_019 },
    ]);
  });

  it('lists each payment of a swap under the bill it goes to, with the one it leaves', () => {
    const onPower = pay({ id: 'a', periodId: 'merc-oct', amountCents: 5_100 });
    const onWater = pay({ id: 'b', periodId: 'water-oct', amountCents: 11_890 });
    const [mixup] = findMixups(bills, [onPower, onWater]);
    expect(previewMixup(mixup!)).toEqual([
      { periodId: 'merc-oct', amountCents: 11_890, fromPeriodId: 'water-oct' },
      { periodId: 'water-oct', amountCents: 5_100, fromPeriodId: 'merc-oct' },
    ]);
  });

  it('lists the one payment a move takes, and where from', () => {
    const first = pay({ id: 'a', periodId: 'merc-oct', amountCents: 11_890 });
    const again = pay({ id: 'b', periodId: 'merc-oct', amountCents: 5_019 });
    const [mixup] = findMixups(bills, [first, again]);
    expect(previewMixup(mixup!)).toEqual([{ periodId: 'water-oct', amountCents: 5_019, fromPeriodId: 'merc-oct' }]);
  });
});
