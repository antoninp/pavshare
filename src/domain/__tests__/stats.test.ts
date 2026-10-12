import { describe, expect, it } from 'vitest';
import {
  billName,
  monthInName,
  supplierName,
  buildBills,
  buildStats,
  categoryOf,
  forHouse,
  lastMonths,
  monthValues,
  monthsBefore,
  OTHER_LABEL,
  summarise,
} from '../stats';
import type { BillPeriod, Charge, Room } from '../types';

const rooms: Room[] = [
  { id: 'a', name: 'Room A', houseId: 'A', persons: 2, active: true },
  { id: 'b', name: 'Room B', houseId: 'A', persons: 1, active: true },
  { id: 'c', name: 'House B', houseId: 'B', persons: 3, active: true },
];

function charge(label: string, amountCents: number, extra: Partial<Charge> = {}): Charge {
  return {
    id: `charge-${label}-${amountCents}`,
    label,
    source: 'test',
    amountCents,
    houseIds: ['A'],
    basis: 'perPerson',
    collect: true,
    ...extra,
  };
}

function period(over: Partial<BillPeriod> = {}): BillPeriod {
  return {
    id: 'p1',
    label: 'March',
    startDate: '2026-03-01',
    endDate: '2026-03-28',
    daysInPeriod: 28,
    status: 'published',
    charges: [charge('Electricity', 21_000)],
    occupancy: {},
    createdAt: '',
    updatedAt: '',
    ...over,
  };
}

const whole = (periods: BillPeriod[]) => {
  const stats = buildStats(periods, rooms, []);
  return { stats, summary: summarise(stats, stats.months) };
};

describe('the weekly rate', () => {
  it('spreads a bill over the people who pay it and the weeks it covers', () => {
    const { summary } = whole([period()]);
    expect(summary.totalCents).toBe(21_000);
    expect(summary.perPersonPerWeekCents).toBe(1_750);
    expect(summary.perWeekCents).toBe(5_250);
  });

  it('counts a part-period resident only for the days they were here', () => {
    const { summary } = whole([period({ occupancy: { b: { persons: 1, occupiedDays: 14 } } })]);
    expect(summary.perPersonPerWeekCents).toBe(2_100);
  });

  it('does not count B as sharing house A electricity', () => {
    const { summary } = whole([
      period({
        charges: [charge('Electricity', 21_000), charge('Broadband', 16_800, { houseIds: ['A', 'B'] })],
      }),
    ]);
    expect(summary.perPersonPerWeekCents).toBe(2_450);
    expect(summary.categories.map((c) => c.perPersonPerWeekCents)).toEqual([1_750, 700]);
  });

  it('adds water and power over the same weeks rather than halving each', () => {
    const water = period({ id: 'w', label: 'Water', charges: [charge('Water', 10_500)] });
    const { summary } = whole([water, period()]);
    expect(summary.totalCents).toBe(31_500);
    expect(summary.perPersonPerWeekCents).toBe(875 + 1_750);
    expect(summary.perWeekCents).toBe(2_625 + 5_250);
  });

  it('is not dragged down by a month still waiting on one of its bills', () => {
    const power = period({ endDate: '2026-04-30', daysInPeriod: 61, charges: [charge('Electricity', 61_000)] });
    const water = period({ id: 'w', endDate: '2026-03-31', daysInPeriod: 31, charges: [charge('Water', 31_000)] });
    const { summary } = whole([power, water]);
    expect(summary.perPersonPerWeekCents).toBe(Math.round((1_000 / 3) * 7 * 2));
  });

  it('leaves drafts out, and has nothing to divide by rather than dividing by zero', () => {
    const { stats, summary } = whole([period({ status: 'draft' })]);
    expect(stats.months).toEqual([]);
    expect(summary.totalCents).toBe(0);
    expect(summary.perPersonPerWeekCents).toBe(0);
  });

  it('counts what the suppliers billed, including charges paid direct', () => {
    const { summary } = whole([
      period({ charges: [charge('Electricity', 21_000), charge('B power', 5_000, { collect: false })] }),
    ]);
    expect(summary.totalCents).toBe(26_000);
  });
});

describe('calendar months', () => {
  it('splits a bill across the months it covers, by days', () => {
    const { stats } = whole([
      period({
        startDate: '2026-03-17',
        endDate: '2026-04-15',
        daysInPeriod: 30,
        charges: [charge('Water', 30_000)],
      }),
    ]);
    expect(stats.months.map((m) => m.key)).toEqual(['2026-03', '2026-04']);
    expect(stats.months.map((m) => monthValues(m, 'house'))).toEqual([[15_000], [15_000]]);
  });

  it("places a charge by the dates it covers, not its bill's", () => {
    const { stats } = whole([
      period({
        startDate: '2026-07-01',
        endDate: '2026-07-31',
        daysInPeriod: 31,
        charges: [charge('Broadband', 11_100, { coversFrom: '2026-08-01', coversTo: '2026-08-31' })],
      }),
    ]);
    expect(stats.months.map((m) => m.key)).toEqual(['2026-08']);
  });

  it('fills in a month nobody was billed for, so the gap shows', () => {
    const april = period({ id: 'p2', startDate: '2026-05-01', endDate: '2026-05-28' });
    const { stats } = whole([period(), april]);
    expect(stats.months.map((m) => m.key)).toEqual(['2026-03', '2026-04', '2026-05']);
    expect(monthValues(stats.months[1]!, 'house')).toEqual([0]);
  });

  it('flags a month still waiting on a bill that usually arrives', () => {
    const power = period({ endDate: '2026-05-31', daysInPeriod: 92, charges: [charge('Electricity', 92_000)] });
    const water = period({ id: 'w', endDate: '2026-04-30', daysInPeriod: 61, charges: [charge('Water', 61_000)] });
    const { stats } = whole([power, water]);
    expect(stats.months.map((m) => m.waitingOn)).toEqual([[], [], ['Water']]);
  });

  it('measures a month per person a week, or as one room’s share', () => {
    const { stats } = whole([period()]);
    const march = stats.months[0]!;
    expect(monthValues(march, 'person')).toEqual([1_750]);
    expect(monthValues(march, 'room', 'a')).toEqual([14_000]);
    expect(monthValues(march, 'room', null)).toEqual([0]);
  });

  it('compares the last months with the same number just before', () => {
    const months = ['01', '02', '03', '04'].map((m, i) =>
      period({ id: `p${i}`, startDate: `2026-${m}-01`, endDate: `2026-${m}-28` }),
    );
    const { stats } = whole(months);
    expect(lastMonths(stats, 2).map((m) => m.key)).toEqual(['2026-03', '2026-04']);
    expect(monthsBefore(stats, 2).map((m) => m.key)).toEqual(['2026-01', '2026-02']);
    expect(monthsBefore(stats, 3)).toEqual([]);
    expect(lastMonths(stats, 0)).toHaveLength(4);
  });
});

describe('categories', () => {
  it('treats "Broadband" and "Broadband" as one', () => {
    expect(categoryOf('Broadband')).toBe('Broadband');
    expect(categoryOf('Router instalment')).toBe('Router');
    const march = period({ charges: [charge('Broadband', 11_000)] });
    const april = period({ id: 'p2', startDate: '2026-04-01', endDate: '2026-04-28', charges: [charge('broadband', 11_000)] });
    const { stats, summary } = whole([march, april]);
    expect(stats.categories).toEqual(['Broadband']);
    expect(summary.categories[0]!.cents).toBe(22_000);
  });

  it('keeps the biggest first, in the same slot every month', () => {
    const march = period({ charges: [charge('Electricity', 21_000), charge('Broadband', 5_000)] });
    const april = period({
      id: 'p2',
      startDate: '2026-04-01',
      endDate: '2026-04-28',
      charges: [charge('Broadband', 11_000)],
    });
    const { stats } = whole([march, april]);
    expect(stats.categories).toEqual(['Electricity', 'Broadband']);
    expect(stats.months.map((m) => monthValues(m, 'house'))).toEqual([
      [21_000, 5_000],
      [0, 11_000],
    ]);
  });

  it('folds a long tail into "Other" rather than inventing colours', () => {
    const many = Array.from({ length: 9 }, (_, i) => charge(`Charge ${i}`, (9 - i) * 1_000));
    const { stats, summary } = whole([period({ charges: many })]);
    expect(stats.categories).toHaveLength(5);
    expect(stats.categories.at(-1)).toBe(OTHER_LABEL);
    expect(summary.categories.at(-1)!.cents).toBe(15_000);
    expect(summary.categories.reduce((a, c) => a + c.cents, 0)).toBe(summary.totalCents);
    expect(summary.categories.at(-1)!.perPersonPerWeekCents).toBe(Math.round(15_000 / 12));
  });

  it('gives each category its share of the whole', () => {
    const { summary } = whole([period({ charges: [charge('Electricity', 30_000), charge('Water', 10_000)] })]);
    expect(summary.categories[0]!.share).toBeCloseTo(0.75, 9);
    expect(summary.categories[1]!.share).toBeCloseTo(0.25, 9);
  });
});

describe('one house at a time', () => {
  const bills = [
    period({
      charges: [
        charge('Electricity', 21_000),
        charge('Electricity', 12_000, { id: 'b-power', houseIds: ['B'] }),
        charge('Water', 16_800, { houseIds: ['A', 'B'] }),
      ],
    }),
  ];

  it("gives a B resident B's electricity, not house A's", () => {
    const stats = buildStats(bills, rooms, []);
    const house = forHouse(stats, 'B');
    const aa = summarise(house, house.months);
    expect(aa.categories.map((c) => c.perPersonPerWeekCents)).toEqual([1_000, 700]);
    expect(aa.perPersonPerWeekCents).toBe(1_700);
    expect(aa.totalCents).toBe(12_000 + 8_400);
  });

  it("gives house A its own electricity and its share of the water", () => {
    const stats = buildStats(bills, rooms, []);
    const house = forHouse(stats, 'A');
    const ha = summarise(house, house.months);
    expect(ha.perPersonPerWeekCents).toBe(1_750 + 700);
    expect(ha.rooms.map((r) => r.roomId).sort()).toEqual(['a', 'b']);
    expect(ha.perWeekCents).toBe(Math.round((21_000 + 8_400) / 4));
  });

  it('leaves the whole household as it was when no house is picked', () => {
    const stats = buildStats(bills, rooms, []);
    expect(forHouse(stats, null)).toBe(stats);
  });

  it('flags a month waiting on a bill only for the house that pays it', () => {
    const power = period({ endDate: '2026-05-31', daysInPeriod: 92, charges: [charge('Electricity', 92_000)] });
    const waterb = period({
      id: 'w',
      endDate: '2026-04-30',
      daysInPeriod: 61,
      charges: [charge('Water', 61_000, { houseIds: ['B'] })],
    });
    const stats = buildStats([power, waterb], rooms, []);
    expect(forHouse(stats, 'B').months.map((m) => m.waitingOn)).toEqual([[], [], ['Water']]);
    expect(forHouse(stats, 'A').months.map((m) => m.waitingOn)).toEqual([[], [], []]);
  });
});

describe('rooms', () => {
  it('rates each room per person, so a room of two is not simply "more"', () => {
    const { summary } = whole([period()]);
    const a = summary.rooms.find((r) => r.roomId === 'a')!;
    const b = summary.rooms.find((r) => r.roomId === 'b')!;
    expect(a.perPersonPerWeekCents).toBe(1_750);
    expect(b.perPersonPerWeekCents).toBe(1_750);
    expect(a.cents).toBe(14_000);
    expect(b.cents).toBe(7_000);
    expect(a.perWeekCents).toBe(3_500);
  });

  it('leaves out a room that paid nothing in those months', () => {
    const { summary } = whole([period()]);
    expect(summary.rooms.map((r) => r.roomId)).not.toContain('c');
  });

  it('counts a room once across overlapping bills of the same kind', () => {
    const again = period({ id: 'p2', charges: [charge('Electricity', 21_000, { id: 'second' })] });
    const { summary } = whole([period(), again]);
    const a = summary.rooms.find((r) => r.roomId === 'a')!;
    expect(a.perPersonPerWeekCents).toBe(3_500);
  });
});

describe('bill by bill', () => {
  const power = period({
    id: 'power',
    label: 'Power March 2026',
    charges: [charge('Electricity', 21_000), charge('Broadband', 11_100, { houseIds: ['A', 'B'] })],
  });
  const water = period({
    id: 'water',
    label: 'Water March 2026',
    startDate: '2026-03-10',
    endDate: '2026-04-09',
    charges: [charge('Water', 40_000, { houseIds: ['A', 'B'] })],
  });

  it('gives each bill its own total, by category, without spreading it over months', () => {
    const stats = buildStats([power, water], rooms, []);
    const bills = buildBills([power, water], rooms, [], stats.categories);
    expect(bills.map((b) => b.label)).toEqual(['Water March 2026', 'Power March 2026']);
    const powerBill = bills.find((b) => b.periodId === 'power')!;
    expect(powerBill.total).toBe(32_100);
    expect(powerBill.values[stats.categories.indexOf('Electricity')]).toBe(21_000);
    expect(powerBill.values[stats.categories.indexOf('Broadband')]).toBe(11_100);
  });

  it("shows one house's share of each bill", () => {
    const stats = buildStats([power, water], rooms, []);
    const inHouse = new Set(rooms.filter((r) => r.houseId === 'B').map((r) => r.id));
    const bills = buildBills([power, water], rooms, [], stats.categories, inHouse);
    const powerBill = bills.find((b) => b.periodId === 'power')!;
    expect(powerBill.values[stats.categories.indexOf('Electricity')]).toBe(0);
    expect(powerBill.values[stats.categories.indexOf('Broadband')]).toBe(5_550);
  });

  it('leaves drafts out', () => {
    const stats = buildStats([power], rooms, []);
    expect(buildBills([period({ status: 'draft' })], rooms, [], stats.categories)).toEqual([]);
  });
});

describe('filtering bills', () => {
  it('calls a bill by the name the house gives it, however many charges it carries', () => {
    const power = period({
      id: 'm',
      label: 'Power March 2026',
      charges: [
        charge('Electricity', 21_000, { source: 'Power Ltd' }),
        charge('Broadband', 11_100, { source: 'Power Ltd', houseIds: ['A', 'B'] }),
      ],
    });
    const water = period({
      id: 'w',
      label: 'Water March 2026',
      charges: [charge('Water', 40_000, { source: 'Example Property Services' })],
    });
    const stats = buildStats([power, water], rooms, []);
    const bills = buildBills([power, water], rooms, [], stats.categories);
    expect(bills.find((b) => b.periodId === 'm')!.kind).toBe('Power');
    expect(bills.find((b) => b.periodId === 'w')!.kind).toBe('Water');

    const onlyB = new Set(rooms.filter((r) => r.houseId === 'B').map((r) => r.id));
    const scoped = buildBills([power, water], rooms, [], stats.categories, onlyB);
    expect(scoped.find((b) => b.periodId === 'm')!.kind).toBe('Power');
  });

  it('falls back to the supplier, then to what the bill is mostly for', () => {
    const byMonth = period({
      id: 'm',
      label: 'March 2026',
      charges: [
        charge('Electricity', 21_000, { source: 'Power Ltd' }),
        charge('Broadband', 11_100, { source: 'Power Ltd', houseIds: ['A', 'B'] }),
      ],
    });
    const noSource = period({ id: 'n', label: 'April 2026', charges: [charge('Water', 40_000, { source: '' })] });
    const stats = buildStats([byMonth, noSource], rooms, []);
    const bills = buildBills([byMonth, noSource], rooms, [], stats.categories);
    expect(bills.find((b) => b.periodId === 'm')!.kind).toBe('Power');
    expect(bills.find((b) => b.periodId === 'n')!.kind).toBe('Water');
  });
});

describe('billName and supplierName', () => {
  it('takes the name ahead of the month', () => {
    expect(billName('Power September 2026')).toBe('Power');
    expect(billName('Water Aug 2026')).toBe('Water');
    expect(billName('B power July 2026')).toBe('B power');
    expect(billName('August 2026')).toBeNull();
    expect(billName('Power')).toBeNull();
  });

  it('drops the company endings people do not say', () => {
    expect(supplierName('Power Ltd')).toBe('Power');
    expect(supplierName('Example Water Services Limited')).toBe('Example Water Services');
    expect(supplierName('Acme Ltd, NZ')).toBe('Acme');
    expect(supplierName('Example Property Services')).toBe('Example Property Services');
    expect(supplierName('  ')).toBeNull();
  });
});

describe('monthInName', () => {
  it('finds the month in a bill name, with what comes either side', () => {
    expect(monthInName('Power September 2026')).toEqual({
      before: 'Power ',
      word: 'September',
      index: 8,
      after: ' 2026',
    });
    expect(monthInName('July 2026')).toEqual({ before: '', word: 'July', index: 6, after: ' 2026' });
  });

  it('knows a month already written short', () => {
    expect(monthInName('Water Aug 2026')?.index).toBe(7);
    expect(monthInName('Water Sept 2026')?.index).toBe(8);
  });

  it('is null for a name with no month', () => {
    expect(monthInName('New bill')).toBeNull();
  });
});
