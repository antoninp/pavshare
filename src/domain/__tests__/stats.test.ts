import { describe, expect, it } from 'vitest';
import { buildStack, buildStats, OTHER_LABEL } from '../stats';
import type { BillPeriod, Charge, Room } from '../types';

const rooms: Room[] = [
  { id: 'a', name: 'Room A', houseId: 'A', persons: 2, active: true },
  { id: 'b', name: 'Room B', houseId: 'A', persons: 1, active: true },
];

function charge(label: string, amountCents: number, extra: Partial<Charge> = {}): Charge {
  return {
    id: `charge-${label}`,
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

describe('buildStats', () => {
  it('turns a period into person-weeks and a weekly rate per person', () => {
    const stats = buildStats([period()], rooms, []);
    expect(stats.totalPersonWeeks).toBe(12);
    expect(stats.perPersonPerWeekCents).toBe(1_750);
    expect(stats.weeks).toBe(4);
    expect(stats.perWeekCents).toBe(5_250);
  });

  it('counts a part-period resident only for the days they were here', () => {
    const stats = buildStats(
      [period({ occupancy: { b: { persons: 1, occupiedDays: 14 } } })],
      rooms,
      [],
    );
    expect(stats.totalPersonWeeks).toBe(10);
    expect(stats.perPersonPerWeekCents).toBe(2_100);
  });

  it('leaves drafts out — they are not real yet', () => {
    const stats = buildStats([period({ status: 'draft' })], rooms, []);
    expect(stats.periods).toEqual([]);
    expect(stats.totalBilledCents).toBe(0);
    expect(stats.perPersonPerWeekCents).toBe(0);
  });

  it('counts what the suppliers billed, including charges paid direct', () => {
    const stats = buildStats(
      [period({ charges: [charge('Electricity', 21_000), charge('B power', 5_000, { collect: false })] })],
      rooms,
      [],
    );
    expect(stats.totalBilledCents).toBe(26_000);
  });

  it('orders periods oldest first, whatever order they arrive in', () => {
    const august = period({
      id: 'p2',
      label: 'August',
      startDate: '2026-08-01',
      endDate: '2026-08-28',
    });
    const stats = buildStats([august, period()], rooms, []);
    expect(stats.periods.map((p) => p.label)).toEqual(['March', 'August']);
  });

  it('counts weeks once when a water bill and a power bill cover the same ones', () => {
    const water = period({ id: 'w', label: 'Water — March', charges: [charge('Water', 10_500)] });
    const power = period({ id: 'm', label: 'Power — March' });
    const stats = buildStats([water, power], rooms, []);

    expect(stats.totalBilledCents).toBe(31_500);
    expect(stats.totalPersonWeeks).toBe(12);
    expect(stats.weeks).toBe(4);
    expect(stats.perPersonPerWeekCents).toBe(2_625);
    expect(stats.periods.map((p) => p.personWeeks)).toEqual([12, 12]);
  });

  it('counts a room once across overlapping bills too', () => {
    const water = period({ id: 'w', label: 'Water — March', charges: [charge('Water', 10_500)] });
    const stats = buildStats([water, period()], rooms, []);
    const roomA = stats.rooms.find((r) => r.roomId === 'a')!;
    expect(roomA.personWeeks).toBe(8);
    expect(roomA.shareCents).toBe(21_000);
    expect(roomA.perPersonPerWeekCents).toBe(2_625);
  });

  it('breaks a period down by charge, biggest first', () => {
    const stats = buildStats(
      [period({ charges: [charge('Broadband', 11_000), charge('Electricity', 21_000)] })],
      rooms,
      [],
    );
    expect(stats.periods[0]!.byCategory).toEqual([
      { label: 'Electricity', cents: 21_000 },
      { label: 'Broadband', cents: 11_000 },
    ]);
  });

  it('folds a long tail of charges into "Other" rather than inventing colours', () => {
    const many = Array.from({ length: 9 }, (_, i) => charge(`Charge ${i}`, (9 - i) * 1_000));
    const stats = buildStats([period({ charges: many })], rooms, []);
    expect(stats.categories).toHaveLength(5);
    expect(stats.categories.at(-1)).toEqual({
      label: OTHER_LABEL,
      cents: 1_000 + 2_000 + 3_000 + 4_000 + 5_000,
    });
    expect(stats.categories.reduce((a, c) => a + c.cents, 0)).toBe(stats.totalBilledCents);
  });

  it('rates each room per person, so a room of two is not simply "more"', () => {
    const stats = buildStats([period()], rooms, []);
    const [a, b] = stats.rooms;
    expect(a!.perPersonPerWeekCents).toBe(1_750);
    expect(b!.perPersonPerWeekCents).toBe(1_750);
    expect(a!.shareCents).toBe(14_000);
    expect(b!.shareCents).toBe(7_000);
    expect(a!.perWeekCents).toBe(3_500);
  });

  it('lines every month up against the same categories, in the same order', () => {
    const march = period({ charges: [charge('Electricity', 21_000), charge('Broadband', 5_000)] });
    const april = period({
      id: 'p2',
      label: 'April',
      startDate: '2026-04-01',
      endDate: '2026-04-28',
      charges: [charge('Broadband', 11_000)],
    });
    const stack = buildStack(buildStats([march, april], rooms, []));

    expect(stack.labels).toEqual(['Electricity', 'Broadband']);
    expect(stack.periods.map((p) => p.values)).toEqual([
      [21_000, 5_000],
      [0, 11_000],
    ]);
  });

  it('counts a folded charge under Other in every month too', () => {
    const many = Array.from({ length: 9 }, (_, i) => charge(`Charge ${i}`, (9 - i) * 1_000));
    const stack = buildStack(buildStats([period({ charges: many })], rooms, []));
    expect(stack.labels.at(-1)).toBe(OTHER_LABEL);
    expect(stack.periods[0]!.values.at(-1)).toBe(15_000);
    expect(stack.periods[0]!.values.reduce((a, b) => a + b, 0)).toBe(stack.periods[0]!.total);
  });

  it('adds up across months', () => {
    const april = period({ id: 'p2', label: 'April', startDate: '2026-04-01', endDate: '2026-04-28' });
    const stats = buildStats([period(), april], rooms, []);
    expect(stats.totalBilledCents).toBe(42_000);
    expect(stats.totalPersonWeeks).toBe(24);
    expect(stats.perPersonPerWeekCents).toBe(1_750);
    expect(stats.rooms[0]!.shareCents).toBe(28_000);
  });
});
