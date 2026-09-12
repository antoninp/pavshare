/** What the household actually spends. */

import { computePeriod } from './calc';
import type { BillPeriod, Payment, Room } from './types';

export const MAX_CATEGORIES = 4;
export const OTHER_LABEL = 'Other';

export interface CategorySpend {
  label: string;
  cents: number;
}

export interface PeriodSpend {
  periodId: string;
  label: string;
  startDate: string;
  days: number;
  billedCents: number;
  personWeeks: number;
  perPersonPerWeekCents: number;
  byCategory: CategorySpend[];
}

export interface RoomSpend {
  roomId: string;
  roomName: string;
  houseId: string;
  shareCents: number;
  personWeeks: number;
  perWeekCents: number;
  perPersonPerWeekCents: number;
}

export interface Stats {
  periods: PeriodSpend[];
  categories: CategorySpend[];
  rooms: RoomSpend[];
  totalBilledCents: number;
  totalPersonWeeks: number;
  perPersonPerWeekCents: number;
  perWeekCents: number;
  weeks: number;
}

export function buildStats(periods: BillPeriod[], rooms: Room[], payments: Payment[]): Stats {
  const ordered = [...periods]
    .filter((p) => p.status !== 'draft')
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.label.localeCompare(b.label));

  const roomTotals = new Map<string, { shareCents: number; personWeeks: number }>();
  const categoryTotals = new Map<string, number>();
  const roomDays = new Map<string, Map<string, number>>();
  const coveredDays = new Set<string>();

  const periodSpend: PeriodSpend[] = ordered.map((period) => {
    const result = computePeriod(period, rooms, payments);
    const days = eachDay(period.startDate, period.endDate);
    for (const day of days) coveredDays.add(day);

    let personWeeks = 0;
    for (const statement of result.statements) {
      const weeks = weeksOf(statement.occupancy.persons, statement.occupancy.occupiedDays);
      personWeeks += weeks;

      const running = roomTotals.get(statement.roomId) ?? { shareCents: 0, personWeeks: 0 };
      running.shareCents += statement.totalDueCents + statement.directDueCents;
      running.personWeeks += weeks;
      roomTotals.set(statement.roomId, running);

      const perPeriod = period.daysInPeriod > 0 ? period.daysInPeriod : days.length;
      const perDay =
        perPeriod > 0
          ? (Math.max(0, statement.occupancy.persons) * Math.max(0, statement.occupancy.occupiedDays)) /
            perPeriod
          : 0;
      const dayMap = roomDays.get(statement.roomId) ?? new Map<string, number>();
      for (const day of days) dayMap.set(day, Math.max(dayMap.get(day) ?? 0, perDay));
      roomDays.set(statement.roomId, dayMap);
    }

    const byCategory = new Map<string, number>();
    for (const charge of period.charges) {
      const label = charge.label.trim() || 'Unnamed charge';
      byCategory.set(label, (byCategory.get(label) ?? 0) + charge.amountCents);
      categoryTotals.set(label, (categoryTotals.get(label) ?? 0) + charge.amountCents);
    }

    return {
      periodId: period.id,
      label: period.label,
      startDate: period.startDate,
      days: period.daysInPeriod,
      billedCents: result.billedCents,
      personWeeks,
      perPersonPerWeekCents: rate(result.billedCents, personWeeks),
      byCategory: sortedCategories(byCategory),
    };
  });

  const totalBilledCents = periodSpend.reduce((a, p) => a + p.billedCents, 0);
  const dated = coveredDays.size > 0;
  const totalPersonWeeks = dated
    ? personDaysIn(roomDays) / 7
    : periodSpend.reduce((a, p) => a + p.personWeeks, 0);
  const weeks = dated
    ? coveredDays.size / 7
    : periodSpend.reduce((a, p) => a + p.days / 7, 0);

  const roomSpend = rooms
    .filter((room) => roomTotals.has(room.id))
    .map((room) => {
      const totals = roomTotals.get(room.id)!;
      const personWeeks = dated ? daysTotal(roomDays.get(room.id)) / 7 : totals.personWeeks;
      return {
        roomId: room.id,
        roomName: room.name,
        houseId: room.houseId,
        shareCents: totals.shareCents,
        personWeeks,
        perWeekCents: rate(totals.shareCents, weeks),
        perPersonPerWeekCents: rate(totals.shareCents, personWeeks),
      };
    })
    .sort((a, b) => b.perPersonPerWeekCents - a.perPersonPerWeekCents);

  return {
    periods: periodSpend,
    categories: foldTail(sortedCategories(categoryTotals)),
    rooms: roomSpend,
    totalBilledCents,
    totalPersonWeeks,
    perPersonPerWeekCents: rate(totalBilledCents, totalPersonWeeks),
    perWeekCents: rate(totalBilledCents, weeks),
    weeks,
  };
}

export interface Stack {
  labels: string[];
  periods: Array<{
    periodId: string;
    label: string;
    values: number[];
    total: number;
    perPersonPerWeekCents: number;
  }>;
}

export function buildStack(stats: Stats): Stack {
  const labels = stats.categories.map((c) => c.label);
  const kept = new Set(labels.filter((label) => label !== OTHER_LABEL));
  const otherIndex = labels.indexOf(OTHER_LABEL);

  return {
    labels,
    periods: stats.periods.map((period) => {
      const values = labels.map(() => 0);
      for (const entry of period.byCategory) {
        const index = kept.has(entry.label) ? labels.indexOf(entry.label) : otherIndex;
        if (index >= 0) values[index] = (values[index] ?? 0) + entry.cents;
      }
      return {
        periodId: period.periodId,
        label: period.label,
        values,
        total: period.billedCents,
        perPersonPerWeekCents: period.perPersonPerWeekCents,
      };
    }),
  };
}

function eachDay(startISO: string, endISO: string): string[] {
  const start = Date.parse(`${startISO}T00:00:00Z`);
  const end = Date.parse(`${endISO}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return [];

  const days: string[] = [];
  for (let time = start; time <= end && days.length < 800; time += 86_400_000) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}

function daysTotal(dayMap: Map<string, number> | undefined): number {
  if (!dayMap) return 0;
  let total = 0;
  for (const value of dayMap.values()) total += value;
  return total;
}

function personDaysIn(roomDays: Map<string, Map<string, number>>): number {
  let total = 0;
  for (const dayMap of roomDays.values()) total += daysTotal(dayMap);
  return total;
}

function weeksOf(persons: number, days: number): number {
  if (!Number.isFinite(persons) || !Number.isFinite(days)) return 0;
  return (Math.max(0, persons) * Math.max(0, days)) / 7;
}

function rate(cents: number, units: number): number {
  if (!Number.isFinite(units) || units <= 0) return 0;
  return Math.round(cents / units);
}

function sortedCategories(totals: Map<string, number>): CategorySpend[] {
  return [...totals.entries()]
    .map(([label, cents]) => ({ label, cents }))
    .sort((a, b) => b.cents - a.cents || a.label.localeCompare(b.label));
}

function foldTail(categories: CategorySpend[]): CategorySpend[] {
  if (categories.length <= MAX_CATEGORIES + 1) return categories;
  const kept = categories.slice(0, MAX_CATEGORIES);
  const rest = categories.slice(MAX_CATEGORIES).reduce((a, c) => a + c.cents, 0);
  return [...kept, { label: OTHER_LABEL, cents: rest }];
}
