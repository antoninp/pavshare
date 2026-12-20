/** What the household actually spends. */

import { computePeriod } from './calc';
import type { BillPeriod, LineName, Payment, Room } from './types';

export const MAX_CATEGORIES = 4;
export const OTHER_LABEL = 'Other';

const REGULAR_SHARE = 0.5;
const COVERED_ENOUGH = 0.8;

export interface RoomPart {
  cents: number;
  personDays: number;
  coveredDays: number;
}

export interface CategoryMonth {
  cents: number;
  coveredDays: number;
  personDays: number;
  rooms: Record<string, RoomPart>;
}

export interface MonthStats {
  key: string;
  days: number;
  categories: CategoryMonth[];
  waitingOn: string[];
}

export interface Stats {
  categories: string[];
  months: MonthStats[];
  rooms: Room[];
}

export interface Summary {
  months: MonthStats[];
  totalCents: number;
  perPersonPerWeekCents: number;
  perWeekCents: number;
  categories: Array<{
    label: string;
    cents: number;
    share: number;
    perPersonPerWeekCents: number;
  }>;
  rooms: Array<{
    roomId: string;
    roomName: string;
    houseId: string;
    persons: number;
    cents: number;
    perWeekCents: number;
    perPersonPerWeekCents: number;
  }>;
}

export type Measure = 'house' | 'person' | 'room';

export function categoryOf(label: string, renames: readonly LineName[] = []): string {
  const base = baseOf(label);
  const renamed = renames.find((r) => baseOf(r.from).toLowerCase() === base.toLowerCase());
  return (renamed ? baseOf(renamed.to) : base) || 'Unnamed charge';
}

function baseOf(label: string): string {
  return label
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/\s+instal{1,2}ments?$/i, '')
    .trim();
}

export function buildStats(
  periods: BillPeriod[],
  rooms: Room[],
  payments: Payment[],
  renames: readonly LineName[] = [],
): Stats {
  const days = new Map<string, Map<string, DayCell>>();
  const names = new Map<string, string>();
  const totals = new Map<string, number>();
  const paying = new Set<string>();

  for (const period of periods) {
    if (period.status === 'draft') continue;
    const result = computePeriod(period, rooms, payments);
    const occupancy = new Map(result.statements.map((s) => [s.roomId, s.occupancy]));

    for (const { charge, shares } of result.charges) {
      let window = eachDay(charge.coversFrom ?? period.startDate, charge.coversTo ?? period.endDate);
      if (window.length === 0) window = eachDay(period.startDate, period.endDate);
      if (window.length === 0) continue;

      const label = categoryOf(charge.label, renames);
      const key = label.toLowerCase();
      if (!names.has(key)) names.set(key, label);
      totals.set(key, (totals.get(key) ?? 0) + charge.amountCents);

      const perDay = charge.amountCents / window.length;
      const parts = shares.map((share) => {
        paying.add(share.roomId);
        const occ = occupancy.get(share.roomId);
        const people =
          occ && period.daysInPeriod > 0
            ? (Math.max(0, occ.persons) * Math.max(0, occ.occupiedDays)) / period.daysInPeriod
            : Math.max(0, occ?.persons ?? 0);
        return { roomId: share.roomId, people, perDay: share.shareCents / window.length };
      });

      const byDay = days.get(key) ?? new Map<string, DayCell>();
      days.set(key, byDay);
      for (const day of window) {
        const cell = byDay.get(day) ?? { cents: 0, people: new Map(), roomCents: new Map() };
        byDay.set(day, cell);
        cell.cents += perDay;
        for (const part of parts) {
          cell.people.set(part.roomId, Math.max(cell.people.get(part.roomId) ?? 0, part.people));
          cell.roomCents.set(part.roomId, (cell.roomCents.get(part.roomId) ?? 0) + part.perDay);
        }
      }
    }
  }

  const categories = foldTail(
    [...totals.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([key]) => names.get(key)!),
  );
  const slotOf = (key: string) => {
    const index = categories.findIndex((label) => label.toLowerCase() === key);
    return index >= 0 ? index : categories.indexOf(OTHER_LABEL);
  };

  const slots = categories.map(() => new Map<string, DayCell>());
  for (const [key, byDay] of days) {
    const merged = slots[slotOf(key)]!;
    for (const [day, cell] of byDay) {
      const into = merged.get(day);
      if (!into) {
        merged.set(day, { cents: cell.cents, people: new Map(cell.people), roomCents: new Map(cell.roomCents) });
        continue;
      }
      into.cents += cell.cents;
      for (const [roomId, people] of cell.people) {
        into.people.set(roomId, Math.max(into.people.get(roomId) ?? 0, people));
      }
      for (const [roomId, cents] of cell.roomCents) {
        into.roomCents.set(roomId, (into.roomCents.get(roomId) ?? 0) + cents);
      }
    }
  }

  const byMonth = new Map<string, CategoryMonth[]>();
  const blank = () => categories.map((): CategoryMonth => ({ cents: 0, coveredDays: 0, personDays: 0, rooms: {} }));
  slots.forEach((byDay, slot) => {
    for (const [day, cell] of byDay) {
      const monthKey = day.slice(0, 7);
      const month = byMonth.get(monthKey) ?? blank();
      byMonth.set(monthKey, month);
      const target = month[slot]!;
      target.cents += cell.cents;
      target.coveredDays += 1;
      for (const [roomId, people] of cell.people) {
        target.personDays += people;
        const room = (target.rooms[roomId] ??= { cents: 0, personDays: 0, coveredDays: 0 });
        room.personDays += people;
        room.cents += cell.roomCents.get(roomId) ?? 0;
        room.coveredDays += 1;
      }
    }
  });

  const keys = monthRange([...byMonth.keys()]);
  const months: MonthStats[] = keys.map((key) => ({
    key,
    days: daysInMonth(key),
    categories: byMonth.get(key) ?? blank(),
    waitingOn: [],
  }));
  markWaiting(months, categories);

  return {
    categories,
    months,
    rooms: rooms.filter((room) => paying.has(room.id)),
  };
}

export function forHouse(stats: Stats, houseId: string | null): Stats {
  if (!houseId) return stats;
  const inHouse = new Set(stats.rooms.filter((r) => r.houseId === houseId).map((r) => r.id));

  const months: MonthStats[] = stats.months.map((month) => ({
    ...month,
    categories: month.categories.map((part) => {
      const rooms: Record<string, RoomPart> = {};
      let cents = 0;
      let personDays = 0;
      let coveredDays = 0;
      for (const [roomId, room] of Object.entries(part.rooms)) {
        if (!inHouse.has(roomId)) continue;
        rooms[roomId] = room;
        cents += room.cents;
        personDays += room.personDays;
        coveredDays = Math.max(coveredDays, room.coveredDays);
      }
      return { cents, personDays, coveredDays, rooms };
    }),
    waitingOn: [],
  }));
  markWaiting(months, stats.categories);

  return {
    categories: stats.categories,
    months,
    rooms: stats.rooms.filter((room) => inHouse.has(room.id)),
  };
}

export function summarise(stats: Stats, months: MonthStats[]): Summary {
  const perCategory = stats.categories.map((label, slot) => {
    let cents = 0;
    let coveredDays = 0;
    let personDays = 0;
    for (const month of months) {
      const part = month.categories[slot]!;
      cents += part.cents;
      coveredDays += part.coveredDays;
      personDays += part.personDays;
    }
    return { label, cents, coveredDays, personDays };
  });

  const totalCents = perCategory.reduce((a, c) => a + c.cents, 0);

  const rooms = stats.rooms
    .map((room) => {
      let cents = 0;
      let perWeek = 0;
      let perPersonPerWeek = 0;
      stats.categories.forEach((_, slot) => {
        let roomCents = 0;
        let roomPersonDays = 0;
        let coveredDays = 0;
        for (const month of months) {
          const part = month.categories[slot]!;
          coveredDays += part.coveredDays;
          roomCents += part.rooms[room.id]?.cents ?? 0;
          roomPersonDays += part.rooms[room.id]?.personDays ?? 0;
        }
        cents += roomCents;
        perWeek += perWeekOf(roomCents, coveredDays);
        perPersonPerWeek += perWeekOf(roomCents, roomPersonDays);
      });
      return {
        roomId: room.id,
        roomName: room.name,
        houseId: room.houseId,
        persons: room.persons,
        cents: Math.round(cents),
        perWeekCents: Math.round(perWeek),
        perPersonPerWeekCents: Math.round(perPersonPerWeek),
      };
    })
    .filter((room) => room.cents > 0)
    .sort((a, b) => b.perPersonPerWeekCents - a.perPersonPerWeekCents || a.roomName.localeCompare(b.roomName));

  return {
    months,
    totalCents: Math.round(totalCents),
    perPersonPerWeekCents: Math.round(perCategory.reduce((a, c) => a + perWeekOf(c.cents, c.personDays), 0)),
    perWeekCents: Math.round(perCategory.reduce((a, c) => a + perWeekOf(c.cents, c.coveredDays), 0)),
    categories: perCategory.map((c) => ({
      label: c.label,
      cents: Math.round(c.cents),
      share: totalCents > 0 ? c.cents / totalCents : 0,
      perPersonPerWeekCents: Math.round(perWeekOf(c.cents, c.personDays)),
    })),
    rooms,
  };
}

export function monthValues(month: MonthStats, measure: Measure, roomId?: string | null): number[] {
  return month.categories.map((part) => {
    switch (measure) {
      case 'house':
        return Math.round(part.cents);
      case 'person':
        return Math.round(perWeekOf(part.cents, part.personDays));
      case 'room':
        return Math.round(roomId ? (part.rooms[roomId]?.cents ?? 0) : 0);
    }
  });
}

export function lastMonths(stats: Stats, count: number): MonthStats[] {
  return count > 0 ? stats.months.slice(-count) : stats.months;
}

export function monthsBefore(stats: Stats, count: number): MonthStats[] {
  if (count <= 0 || stats.months.length < count * 2) return [];
  return stats.months.slice(-count * 2, -count);
}

interface DayCell {
  cents: number;
  people: Map<string, number>;
  roomCents: Map<string, number>;
}

function markWaiting(months: MonthStats[], categories: string[]): void {
  categories.forEach((label, slot) => {
    const covered = months.map((m) => m.categories[slot]!.coveredDays > 0);
    const count = covered.filter(Boolean).length;
    if (count < 2 || count < months.length * REGULAR_SHARE) return;
    const first = covered.indexOf(true);
    const last = covered.lastIndexOf(true);

    months.forEach((month, index) => {
      if (index < first || index > last + 2) return;
      if (month.categories[slot]!.coveredDays < month.days * COVERED_ENOUGH) {
        month.waitingOn.push(label);
      }
    });
  });
}

function perWeekOf(cents: number, days: number): number {
  if (!Number.isFinite(days) || days <= 0) return 0;
  return (cents / days) * 7;
}

function eachDay(startISO: string | undefined, endISO: string | undefined): string[] {
  const start = Date.parse(`${startISO}T00:00:00Z`);
  const end = Date.parse(`${endISO}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return [];

  const days: string[] = [];
  for (let time = start; time <= end && days.length < 800; time += 86_400_000) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}

function monthRange(keys: string[]): string[] {
  if (keys.length === 0) return [];
  const sorted = [...keys].sort();
  const [firstYear, firstMonth] = sorted[0]!.split('-').map(Number) as [number, number];
  const last = sorted[sorted.length - 1]!;
  const out: string[] = [];
  for (let year = firstYear, month = firstMonth; out.length < 600; month++) {
    if (month > 12) {
      month = 1;
      year++;
    }
    const key = `${year}-${String(month).padStart(2, '0')}`;
    out.push(key);
    if (key === last) break;
  }
  return out;
}

function daysInMonth(key: string): number {
  const [year, month] = key.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function foldTail(labels: string[]): string[] {
  if (labels.length <= MAX_CATEGORIES + 1) return labels;
  return [...labels.slice(0, MAX_CATEGORIES), OTHER_LABEL];
}

export interface BillSpend {
  periodId: string;
  label: string;
  startDate: string;
  endDate: string;
  values: number[];
  total: number;
  kind: string;
}

const MONTH = /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\b/i;

export function billName(label: string): string | null {
  const month = MONTH.exec(label);
  const name = (month ? label.slice(0, month.index) : '').trim();
  return name || null;
}

export function monthInName(
  label: string,
): { before: string; word: string; index: number; after: string } | null {
  const month = MONTH.exec(label);
  if (!month) return null;
  const word = month[0];
  const index = MONTH_STARTS.indexOf(word.slice(0, 3).toLowerCase());
  return {
    before: label.slice(0, month.index),
    word,
    index,
    after: label.slice(month.index + word.length),
  };
}

const MONTH_STARTS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function supplierName(source: string): string | null {
  let name = source.trim();
  for (let previous = ''; previous !== name; ) {
    previous = name;
    name = name.replace(/[\s,]+(NZ|New Zealand|Ltd\.?|Limited|Inc\.?)$/i, '').trim();
  }
  return name || null;
}

export function billKind(label: string, biggest: { source?: string; category: string } | null): string {
  return (
    billName(label) ??
    (biggest?.source ? supplierName(biggest.source) : null) ??
    biggest?.category ??
    ''
  );
}

export function buildBills(
  periods: BillPeriod[],
  rooms: Room[],
  payments: Payment[],
  categories: string[],
  inHouse?: Set<string> | null,
  renames: readonly LineName[] = [],
): BillSpend[] {
  const slotOf = (label: string) => {
    const key = categoryOf(label, renames).toLowerCase();
    const found = categories.findIndex((c) => c.toLowerCase() === key);
    return found >= 0 ? found : categories.indexOf(OTHER_LABEL);
  };

  return periods
    .filter((period) => period.status !== 'draft')
    .map((period) => {
      const result = computePeriod(period, rooms, payments);
      const values = categories.map(() => 0);
      let biggest: { cents: number; source?: string; category: string } | null = null;
      for (const { charge, shares } of result.charges) {
        if (!biggest || charge.amountCents > biggest.cents) {
          biggest = { cents: charge.amountCents, source: charge.source, category: categoryOf(charge.label, renames) };
        }
        const slot = slotOf(charge.label);
        if (slot < 0) continue;
        values[slot] =
          (values[slot] ?? 0) +
          (inHouse
            ? shares.filter((s) => inHouse.has(s.roomId)).reduce((a, s) => a + s.shareCents, 0)
            : charge.amountCents);
      }
      return {
        periodId: period.id,
        label: period.label,
        startDate: period.startDate,
        endDate: period.endDate,
        values,
        total: values.reduce((a, b) => a + b, 0),
        kind: billKind(period.label, biggest),
      };
    })
    .filter((bill) => bill.total > 0)
    .sort((a, b) => b.endDate.localeCompare(a.endDate) || b.label.localeCompare(a.label));
}
