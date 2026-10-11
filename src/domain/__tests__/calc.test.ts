import { describe, expect, it } from 'vitest';
import { buildLedger, computePeriod, daysBetween, daysHere, occupancyFor, splitCharge } from '../calc';
import { HOUSE_A, HOUSE_B, buildSeedData } from '../seed';
import type { BillPeriod, Charge, Payment, Room } from '../types';

const rooms: Room[] = [
  { id: 'r1', name: 'Marlo', houseId: HOUSE_A, persons: 2, active: true },
  { id: 'r2', name: 'Tessa', houseId: HOUSE_A, persons: 2, active: true },
  { id: 'r3', name: 'Ruby', houseId: HOUSE_A, persons: 3, active: true },
  { id: 'r4', name: 'Hugo', houseId: HOUSE_A, persons: 3, active: true },
  { id: 'r5', name: 'Otis', houseId: HOUSE_A, persons: 2, active: true },
  { id: 'rb', name: 'House B', houseId: HOUSE_B, persons: 4, active: true },
];

function period(charges: Charge[], overrides: Partial<BillPeriod> = {}): BillPeriod {
  return {
    id: 'p1',
    label: 'Test period',
    startDate: '2026-07-08',
    endDate: '2026-08-08',
    daysInPeriod: 32,
    status: 'published',
    charges,
    occupancy: {},
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function charge(overrides: Partial<Charge> = {}): Charge {
  return {
    id: 'c1',
    label: 'Test charge',
    source: 'Test',
    amountCents: 10_000,
    houseIds: [HOUSE_A, HOUSE_B],
    basis: 'perPerson',
    collect: true,
    ...overrides,
  };
}

const total = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

describe('scope: who is billed for what', () => {
  it("keeps A's electricity inside house A", () => {
    const elec = charge({ id: 'elec', amountCents: 88_802, houseIds: [HOUSE_A] });
    const result = splitCharge(elec, rooms, period([elec]));

    expect(result.roomIds).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    expect(result.shares.find((s) => s.roomId === 'rb')).toBeUndefined();
    expect(total(result.shares.map((s) => s.shareCents))).toBe(88_802);
  });

  it('shares broadband and the router fees with B', () => {
    const broadband = charge({ id: 'bb', amountCents: 11_100 });
    const result = splitCharge(broadband, rooms, period([broadband]));

    expect(result.roomIds).toContain('rb');
    expect(result.shares.find((s) => s.roomId === 'rb')?.shareCents).toBe(2_775);
    expect(total(result.shares.map((s) => s.shareCents))).toBe(11_100);
  });

  it("records B's own power bill without collecting it", () => {
    const theirBPower = charge({
      id: 'elec-b',
      amountCents: 40_000,
      houseIds: [HOUSE_B],
      collect: false,
    });
    const result = computePeriod(period([theirBPower]), rooms, []);
    const statement = result.statements.find((s) => s.roomId === 'rb')!;

    expect(statement.directDueCents).toBe(40_000);
    expect(statement.totalDueCents).toBe(0);
    expect(result.collectibleCents).toBe(0);
  });
});

describe('splitting weights', () => {
  it('divides per person, not per room', () => {
    const c = charge({ amountCents: 16_000 });
    const shares = splitCharge(c, rooms, period([c])).shares;
    const byRoom = Object.fromEntries(shares.map((s) => [s.roomId, s.shareCents]));

    expect(byRoom['r1']).toBe(2_000);
    expect(byRoom['r3']).toBe(3_000);
    expect(byRoom['rb']).toBe(4_000);
  });

  it('divides equally when the basis is per room', () => {
    const c = charge({ amountCents: 12_000, basis: 'perRoom' });
    const shares = splitCharge(c, rooms, period([c])).shares;
    expect(shares.every((s) => s.shareCents === 2_000)).toBe(true);
  });

  it('honours custom weights verbatim', () => {
    const c = charge({
      amountCents: 10_000,
      basis: 'custom',
      customWeights: { r1: 1, r3: 3, rb: 0 },
    });
    const result = splitCharge(c, rooms, period([c]));
    expect(result.roomIds).toEqual(['r1', 'r3']);
    expect(result.shares.map((s) => s.shareCents)).toEqual([2_500, 7_500]);
  });
});

describe('reconciliation', () => {
  it('allocates every cent of every charge in the seeded household', () => {
    const data = buildSeedData();
    for (const p of data.periods) {
      const result = computePeriod(p, data.rooms, []);
      expect(result.warnings).toEqual([]);
      for (const c of result.charges) {
        expect(total(c.shares.map((s) => s.shareCents))).toBe(c.amountCents);
      }
    }
  });

  it('collects exactly what was billed', () => {
    const charges = [
      charge({ id: 'a', amountCents: 88_802, houseIds: [HOUSE_A] }),
      charge({ id: 'b', amountCents: 11_100 }),
      charge({ id: 'c', amountCents: 1_000 }),
      charge({ id: 'd', amountCents: 18_204 }),
      charge({ id: 'e', amountCents: 24_863 }),
    ];
    const result = computePeriod(period(charges), rooms, []);

    expect(result.billedCents).toBe(143_969);
    expect(result.collectibleCents).toBe(143_969);
    expect(total(result.statements.map((s) => s.totalDueCents))).toBe(143_969);
  });

  it('warns instead of quietly dropping money when a charge has nobody to pay it', () => {
    const orphan = charge({ id: 'orphan', houseIds: ['house-that-does-not-exist'] });
    const result = computePeriod(period([orphan]), rooms, []);

    expect(result.collectibleCents).toBe(0);
    expect(result.warnings.join(' ')).toMatch(/no room to pay it/);
  });
});

describe('part-period occupancy', () => {
  it('redistributes the rest of the bill when a room moves out mid-period', () => {
    const c = charge({ amountCents: 16_000, houseIds: [HOUSE_A] });
    const p = period([c], { occupancy: { r1: { persons: 2, occupiedDays: 16 } } });
    const result = splitCharge(c, rooms, p);

    const marlo = result.shares.find((s) => s.roomId === 'r1')!;
    expect(marlo.shareCents).toBe(1_454);
    expect(total(result.shares.map((s) => s.shareCents))).toBe(16_000);
  });

  it('drops a room that was not there at all', () => {
    const c = charge({ amountCents: 16_000, houseIds: [HOUSE_A] });
    const p = period([c], { occupancy: { r1: { persons: 2, occupiedDays: 0 } } });
    const result = splitCharge(c, rooms, p);

    expect(result.roomIds).not.toContain('r1');
    expect(total(result.shares.map((s) => s.shareCents))).toBe(16_000);
  });
});

describe('move-in and move-out dates', () => {
  const july = period([charge()]);
  const room = (over: Partial<Room>): Room => ({ ...rooms[0]!, ...over });

  it('charges a room with no dates for the whole period, as before', () => {
    expect(daysHere(july, room({}))).toBe(32);
  });

  it('does not reach back into a bill from before someone moved in', () => {
    expect(daysHere(july, room({ from: '2026-09-01' }))).toBe(0);
    const c = charge({ houseIds: [HOUSE_B] });
    const newcomer: Room = { id: 'wren', name: 'Wren', houseId: HOUSE_B, persons: 1, active: true, from: '2026-09-01' };
    const result = splitCharge(c, [...rooms, newcomer], period([c]));
    expect(result.roomIds).toEqual(['rb']);
  });

  it('stops charging a room after its last day', () => {
    expect(daysHere(july, room({ until: '2026-06-30' }))).toBe(0);
  });

  it('counts the part of a bill someone was there for', () => {
    expect(daysHere(july, room({ from: '2026-07-25' }))).toBe(15);
    expect(daysHere(july, room({ until: '2026-07-10' }))).toBe(3);
  });

  it('lets a number typed on the bill win over the dates', () => {
    const typed = period([charge()], { occupancy: { r1: { persons: 1, occupiedDays: 20 } } });
    expect(occupancyFor(typed, room({ id: 'r1', from: '2026-09-01' }))).toEqual({ persons: 1, occupiedDays: 20 });
  });
});

describe('charges with dates of their own', () => {
  const household: Room[] = [
    { id: 'tessa', name: 'Tessa', houseId: HOUSE_A, persons: 2, active: true },
    { id: 'ruby', name: 'Ruby', houseId: HOUSE_A, persons: 3, active: true },
    { id: 'hugo', name: 'Hugo', houseId: HOUSE_A, persons: 2, active: true, until: '2026-10-04' },
    { id: 'otis', name: 'Otis', houseId: HOUSE_A, persons: 2, active: true },
    { id: 'mina', name: 'Mina', houseId: HOUSE_A, persons: 2, active: true },
    { id: 'couple', name: 'New couple', houseId: HOUSE_A, persons: 2, active: true, from: '2026-10-11' },
    { id: 'mabel', name: 'Mabel', houseId: HOUSE_B, persons: 2, active: true },
    { id: 'ivy', name: 'Ivy', houseId: HOUSE_B, persons: 1, active: true },
    { id: 'wren', name: 'Wren', houseId: HOUSE_B, persons: 1, active: true },
  ];
  const electricity = charge({
    id: 'elec', label: 'Electricity', amountCents: 80_249, houseIds: [HOUSE_A],
    coversFrom: '2026-09-05', coversTo: '2026-10-06', daysCovered: 32,
  });
  const broadband = charge({
    id: 'bb', label: 'Broadband', amountCents: 11_100,
    coversFrom: '2026-10-01', coversTo: '2026-10-31', daysCovered: 31,
  });
  const router = charge({
    id: 'router', label: 'Router', amountCents: 1_000,
    coversFrom: '2026-10-01', coversTo: '2026-10-31', daysCovered: 31,
  });
  const october = period([electricity, broadband, router], {
    id: 'power-oct-2026', startDate: '2026-09-05', endDate: '2026-10-06', daysInPeriod: 32,
  });
  const result = computePeriod(october, household, []);
  const share = (chargeId: string, roomId: string) =>
    result.charges.find((c) => c.charge.id === chargeId)!.shares.find((s) => s.roomId === roomId);

  it("counts each room's days within the electricity's own dates", () => {
    expect(share('elec', 'hugo')).toMatchObject({ days: 30, daysCovered: 32, weight: 60 });
    expect(share('elec', 'ruby')).toMatchObject({ days: 32, weight: 96 });
    expect(share('elec', 'couple')).toBeUndefined();
  });

  it("counts each room's days within the broadband's month, not the bill's", () => {
    expect(share('bb', 'hugo')).toMatchObject({ days: 4, daysCovered: 31, weight: 8 });
    expect(share('bb', 'couple')).toMatchObject({ days: 21, daysCovered: 31, weight: 42 });
    expect(share('bb', 'ivy')).toMatchObject({ days: 31, weight: 31 });
  });

  it('splits the router over the same days as the broadband', () => {
    const weights = (id: string) =>
      result.charges.find((c) => c.charge.id === id)!.shares.map((s) => [s.roomId, s.weight]);
    expect(weights('router')).toEqual(weights('bb'));
  });

  it('divides each charge by those weights, to the cent', () => {
    for (const { charge: c, shares } of result.charges) {
      const totalWeight = total(shares.map((s) => s.weight));
      for (const s of shares) {
        expect(Math.abs(s.shareCents - (c.amountCents * s.weight) / totalWeight)).toBeLessThan(1);
      }
      expect(total(shares.map((s) => s.shareCents))).toBe(c.amountCents);
    }
    expect(share('bb', 'hugo')!.shareCents).toBe(196);
    expect(share('bb', 'couple')!.shareCents).toBe(1_029);
    expect(result.collectibleCents).toBe(92_349);
    expect(result.warnings).toEqual([]);
  });

  it('leaves a bill alone when nobody moved during it', () => {
    const settled = household.map(({ from: _from, until: _until, ...room }) => room);
    const withDates = computePeriod(october, settled, []);
    const withoutDates = computePeriod(
      { ...october, charges: october.charges.map(({ coversFrom: _f, coversTo: _t, ...c }) => c) },
      settled,
      [],
    );
    expect(withDates.statements.map((s) => s.totalDueCents)).toEqual(
      withoutDates.statements.map((s) => s.totalDueCents),
    );
  });

  it("keeps people typed on the bill, but days typed on it only for the bill's own dates", () => {
    const typed = { ...october, occupancy: { ruby: { persons: 2, occupiedDays: 10 } } };
    const typedResult = computePeriod(typed, household, []);
    const ruby = (id: string) =>
      typedResult.charges.find((c) => c.charge.id === id)!.shares.find((s) => s.roomId === 'ruby');
    expect(ruby('elec')).toMatchObject({ persons: 2, days: 10, weight: 20 });
    expect(ruby('bb')).toMatchObject({ persons: 2, days: 31, weight: 62 });
  });
});

describe('the spare cent', () => {
  const router = (id: string) =>
    charge({ id, amountCents: 1_000, houseIds: [HOUSE_A, HOUSE_B], basis: 'perPerson' });

  const roundedUpIn = (periodId: string, chargeId: string) => {
    const bill = period([router(chargeId)], { id: periodId });
    const result = computePeriod(bill, rooms, []);
    const shares = result.charges[0]!.shares;
    const most = Math.max(...shares.map((s) => s.shareCents / s.weight));
    return shares.filter((s) => s.shareCents / s.weight === most).map((s) => s.roomId);
  };

  it('does not fall on the same room every bill', () => {
    const landed = new Set(
      ['p-jul', 'p-aug', 'p-sep', 'p-oct', 'p-nov', 'p-dec'].flatMap((id) =>
        roundedUpIn(id, 'router'),
      ),
    );
    expect(landed.size).toBeGreaterThan(1);
  });

  it('does not fall on the same room for every charge of one bill', () => {
    const landed = new Set(
      ['router', 'broadband', 'water', 'power'].flatMap((id) => roundedUpIn('p-aug', id)),
    );
    expect(landed.size).toBeGreaterThan(1);
  });

  it('works the same out every time the same bill is opened', () => {
    const bill = period([router('router')], { id: 'p-aug' });
    const once = computePeriod(bill, rooms, []).charges[0]!.shares.map((s) => s.shareCents);
    const twice = computePeriod(bill, rooms, []).charges[0]!.shares.map((s) => s.shareCents);
    expect(twice).toEqual(once);
    expect(once.reduce((a, b) => a + b, 0)).toBe(1_000);
  });
});

describe('payments and balances', () => {
  const c = charge({ amountCents: 16_000 });

  function payment(overrides: Partial<Payment>): Payment {
    return {
      id: 'pay1',
      periodId: 'p1',
      roomId: 'r1',
      amountCents: 2_000,
      paidOn: '2026-08-20',
      status: 'confirmed',
      recordedBy: 'uid',
      recordedAt: '',
      ...overrides,
    };
  }

  it('counts a payment as soon as it is recorded, checked or not', () => {
    const result = computePeriod(period([c]), rooms, [
      payment({ id: 'a', status: 'confirmed', amountCents: 1_500 }),
      payment({ id: 'b', roomId: 'r2', status: 'claimed', amountCents: 2_000 }),
      payment({ id: 'c', roomId: 'r3', status: 'rejected', amountCents: 3_000 }),
    ]);

    const marlo = result.statements.find((s) => s.roomId === 'r1')!;
    expect(marlo.paidCents).toBe(1_500);
    expect(marlo.uncheckedCents).toBe(0);
    expect(marlo.balanceCents).toBe(500);

    const tessa = result.statements.find((s) => s.roomId === 'r2')!;
    expect(tessa.paidCents).toBe(2_000);
    expect(tessa.uncheckedCents).toBe(2_000);
    expect(tessa.balanceCents).toBe(0);

    const third = result.statements.find((s) => s.roomId === 'r3')!;
    expect(third.paidCents).toBe(0);
    expect(third.uncheckedCents).toBe(0);
    expect(third.balanceCents).toBe(3_000);

    expect(result.collectedCents).toBe(3_500);
    expect(result.uncheckedCents).toBe(2_000);
    expect(result.outstandingCents).toBe(12_500);
  });

  it('puts a room back to owing when a payment is marked not received', () => {
    const claimed = payment({ id: 'a', status: 'claimed', amountCents: 2_000 });
    const before = computePeriod(period([c]), rooms, [claimed]);
    expect(before.statements.find((s) => s.roomId === 'r1')!.balanceCents).toBe(0);

    const after = computePeriod(period([c]), rooms, [{ ...claimed, status: 'rejected' }]);
    expect(after.statements.find((s) => s.roomId === 'r1')!.balanceCents).toBe(2_000);
  });

  it('ignores payments filed against another period', () => {
    const result = computePeriod(period([c]), rooms, [payment({ periodId: 'other' })]);
    expect(result.collectedCents).toBe(0);
  });
});

describe('ledger', () => {
  it('carries an underpayment forward to the next month', () => {
    const p1 = period([charge({ id: 'c1', amountCents: 16_000 })], {
      id: 'p1',
      label: 'July',
      startDate: '2026-07-01',
      status: 'closed',
    });
    const p2 = period([charge({ id: 'c2', amountCents: 16_000 })], {
      id: 'p2',
      label: 'August',
      startDate: '2026-08-01',
      status: 'published',
    });
    const payments: Payment[] = [
      {
        id: 'pay1',
        periodId: 'p1',
        roomId: 'r1',
        amountCents: 1_500,
        paidOn: '2026-07-20',
        status: 'confirmed',
        recordedBy: 'uid',
        recordedAt: '',
      },
    ];

    const ledger = buildLedger('r1', [p2, p1], rooms, payments);
    expect(ledger.entries.map((e) => e.label)).toEqual(['July', 'August']);
    expect(ledger.entries[0]!.runningBalanceCents).toBe(500);
    expect(ledger.entries[1]!.runningBalanceCents).toBe(2_500);
    expect(ledger.balanceCents).toBe(2_500);
  });

  it('settles a month that was paid, even when an earlier one was overpaid', () => {
    const july = period([charge({ amountCents: 16_000 })], {
      id: 'p1',
      label: 'July',
      status: 'published',
    });
    const august = period([charge({ amountCents: 16_000 })], {
      id: 'p2',
      label: 'August',
      startDate: '2026-08-01',
      status: 'published',
    });

    const due = computePeriod(july, rooms, []).statements.find((s) => s.roomId === 'r1')!
      .totalDueCents;
    const paid = (id: string, periodId: string, amountCents: number): Payment => ({
      id,
      periodId,
      roomId: 'r1',
      amountCents,
      paidOn: '2026-08-20',
      status: 'confirmed',
      recordedBy: 'uid',
      recordedAt: '',
    });

    const ledger = buildLedger('r1', [july, august], rooms, [
      paid('a', 'p1', due + 1),
      paid('b', 'p2', due),
    ]);

    expect(ledger.entries[0]!.balanceCents).toBe(-1);
    expect(ledger.entries[1]!.balanceCents).toBe(0);
    expect(ledger.entries[1]!.runningBalanceCents).toBe(-1);
    expect(ledger.balanceCents).toBe(-1);
  });

  it('leaves draft periods out of the balance', () => {
    const draft = period([charge({ amountCents: 16_000 })], { id: 'd', status: 'draft' });
    expect(buildLedger('r1', [draft], rooms, []).balanceCents).toBe(0);
  });
});

describe('daysBetween', () => {
  it('counts both end dates, matching how suppliers state a period', () => {
    expect(daysBetween('2026-07-08', '2026-08-05')).toBe(29);
    expect(daysBetween('2026-08-01', '2026-08-31')).toBe(31);
    expect(daysBetween('2026-07-17', '2026-08-17')).toBe(32);
  });

  it('copes with leap days and bad input', () => {
    expect(daysBetween('2028-02-01', '2028-03-01')).toBe(30);
    expect(daysBetween('2026-08-05', '2026-07-08')).toBe(0);
    expect(daysBetween('nonsense', '2026-08-05')).toBe(0);
  });
});
