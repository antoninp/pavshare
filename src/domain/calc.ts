/** The calculation engine. */

import { allocate } from './money';
import type {
  BillPeriod,
  Charge,
  Occupancy,
  Payment,
  Room,
} from './types';

export interface ChargeShare {
  chargeId: string;
  roomId: string;
  weight: number;
  persons: number;
  days: number;
  daysCovered: number;
  shareCents: number;
}

export interface ChargeResult {
  charge: Charge;
  shares: ChargeShare[];
  amountCents: number;
  collectibleCents: number;
  roomIds: string[];
}

export interface RoomStatement {
  roomId: string;
  roomName: string;
  houseId: string;
  lines: ChargeShare[];
  totalDueCents: number;
  directDueCents: number;
  paidCents: number;
  uncheckedCents: number;
  balanceCents: number;
  occupancy: Occupancy;
}

export interface PeriodResult {
  periodId: string;
  label: string;
  daysInPeriod: number;
  charges: ChargeResult[];
  statements: RoomStatement[];
  billedCents: number;
  collectibleCents: number;
  collectedCents: number;
  uncheckedCents: number;
  outstandingCents: number;
  warnings: string[];
}

export function occupancyFor(period: BillPeriod, room: Room): Occupancy {
  const stored = period.occupancy[room.id];
  if (!stored) return { persons: room.persons, occupiedDays: daysHere(period, room) };
  return {
    persons: Number.isFinite(stored.persons) ? Math.max(0, stored.persons) : room.persons,
    occupiedDays: clamp(stored.occupiedDays ?? daysHere(period, room), 0, period.daysInPeriod),
  };
}

export type ChargeWindow = Pick<BillPeriod, 'startDate' | 'endDate' | 'daysInPeriod'>;

export function hasOwnDates(charge: Charge, period: ChargeWindow): boolean {
  if (!charge.coversFrom || !charge.coversTo) return false;
  if (daysBetween(charge.coversFrom, charge.coversTo) <= 0) return false;
  return charge.coversFrom !== period.startDate || charge.coversTo !== period.endDate;
}

export function chargeWindow(charge: Charge, period: ChargeWindow): ChargeWindow {
  if (!hasOwnDates(charge, period)) return period;
  const length = daysBetween(charge.coversFrom!, charge.coversTo!);
  return {
    startDate: charge.coversFrom!,
    endDate: charge.coversTo!,
    daysInPeriod: charge.daysCovered && charge.daysCovered > 0 ? charge.daysCovered : length,
  };
}

export function occupancyForCharge(period: BillPeriod, charge: Charge, room: Room): Occupancy {
  const occupancy = occupancyFor(period, room);
  if (!hasOwnDates(charge, period)) return occupancy;
  return { persons: occupancy.persons, occupiedDays: daysHere(chargeWindow(charge, period), room) };
}

export function isPartStay(share: ChargeShare, charge: Charge): boolean {
  return charge.basis !== 'custom' && share.days < share.daysCovered;
}

export function daysHere(period: Pick<BillPeriod, 'startDate' | 'endDate' | 'daysInPeriod'>, room: Pick<Room, 'from' | 'until'>): number {
  if (!room.from && !room.until) return period.daysInPeriod;
  const start = room.from && room.from > period.startDate ? room.from : period.startDate;
  const end = room.until && room.until < period.endDate ? room.until : period.endDate;
  const overlap = daysBetween(start, end);
  if (overlap >= daysBetween(period.startDate, period.endDate)) return period.daysInPeriod;
  return clamp(overlap, 0, period.daysInPeriod);
}

export function weightFor(charge: Charge, room: Room, occ: Occupancy): number {
  if (!charge.houseIds.includes(room.houseId)) return 0;
  switch (charge.basis) {
    case 'perPerson':
      return Math.max(0, occ.persons) * Math.max(0, occ.occupiedDays);
    case 'perRoom':
      return Math.max(0, occ.occupiedDays);
    case 'custom':
      return Math.max(0, charge.customWeights?.[room.id] ?? 0);
  }
}

export function splitCharge(
  charge: Charge,
  rooms: Room[],
  period: BillPeriod,
): ChargeResult {
  const daysCovered = chargeWindow(charge, period).daysInPeriod;
  const eligible = rooms
    .map((room) => ({ room, occ: occupancyForCharge(period, charge, room) }))
    .map((entry) => ({ ...entry, weight: weightFor(charge, entry.room, entry.occ) }))
    .filter((entry) => entry.weight > 0);

  const shareCents = allocate(
    charge.amountCents,
    eligible.map((e) => e.weight),
    stableNumber(`${period.id}:${charge.id}`),
  );

  const shares: ChargeShare[] = eligible.map((entry, i) => ({
    chargeId: charge.id,
    roomId: entry.room.id,
    weight: entry.weight,
    persons: entry.occ.persons,
    days: entry.occ.occupiedDays,
    daysCovered,
    shareCents: shareCents[i] ?? 0,
  }));

  return {
    charge,
    shares,
    amountCents: charge.amountCents,
    collectibleCents: charge.collect ? charge.amountCents : 0,
    roomIds: eligible.map((e) => e.room.id),
  };
}

export function computePeriod(
  period: BillPeriod,
  rooms: Room[],
  payments: Payment[],
): PeriodResult {
  const charges = period.charges.map((charge) => splitCharge(charge, rooms, period));
  const byRoom = new Map<string, ChargeShare[]>();
  for (const result of charges) {
    for (const share of result.shares) {
      const list = byRoom.get(share.roomId) ?? [];
      list.push(share);
      byRoom.set(share.roomId, list);
    }
  }

  const collectsById = new Map(period.charges.map((c) => [c.id, c.collect]));
  const periodPayments = payments.filter((p) => p.periodId === period.id);

  const statements: RoomStatement[] = rooms
    .filter((room) => byRoom.has(room.id))
    .map((room) => {
      const lines = byRoom.get(room.id) ?? [];
      let totalDueCents = 0;
      let directDueCents = 0;
      for (const line of lines) {
        if (collectsById.get(line.chargeId)) totalDueCents += line.shareCents;
        else directDueCents += line.shareCents;
      }
      const mine = periodPayments.filter((p) => p.roomId === room.id);
      const paidCents = sum(mine.filter((p) => p.status !== 'rejected').map((p) => p.amountCents));
      const uncheckedCents = sum(
        mine.filter((p) => p.status === 'claimed').map((p) => p.amountCents),
      );
      return {
        roomId: room.id,
        roomName: room.name,
        houseId: room.houseId,
        lines,
        totalDueCents,
        directDueCents,
        paidCents,
        uncheckedCents,
        balanceCents: totalDueCents - paidCents,
        occupancy: occupancyFor(period, room),
      };
    });

  const billedCents = sum(period.charges.map((c) => c.amountCents));
  const collectibleCents = sum(statements.map((s) => s.totalDueCents));
  const collectedCents = sum(statements.map((s) => s.paidCents));
  const uncheckedCents = sum(statements.map((s) => s.uncheckedCents));

  return {
    periodId: period.id,
    label: period.label,
    daysInPeriod: period.daysInPeriod,
    charges,
    statements,
    billedCents,
    collectibleCents,
    collectedCents,
    uncheckedCents,
    outstandingCents: collectibleCents - collectedCents,
    warnings: warningsFor(period, charges),
  };
}

function warningsFor(period: BillPeriod, charges: ChargeResult[]): string[] {
  const warnings: string[] = [];
  if (period.daysInPeriod <= 0) {
    warnings.push('The period length is 0 days, so nothing can be split.');
  }
  for (const result of charges) {
    if (result.amountCents === 0) continue;
    if (result.roomIds.length === 0) {
      warnings.push(
        `"${result.charge.label}" has no room to pay it — check the houses it is shared with, and that those rooms have people and occupied days.`,
      );
      continue;
    }
    const allocated = sum(result.shares.map((s) => s.shareCents));
    if (allocated !== result.amountCents) {
      warnings.push(
        `"${result.charge.label}" only allocated ${allocated} of ${result.amountCents} cents — this is a bug, please report it.`,
      );
    }
  }
  return warnings;
}

export interface LedgerEntry {
  periodId: string;
  label: string;
  dueCents: number;
  paidCents: number;
  balanceCents: number;
  runningBalanceCents: number;
}

export interface RoomLedger {
  roomId: string;
  entries: LedgerEntry[];
  balanceCents: number;
}

export function buildLedger(
  roomId: string,
  periods: BillPeriod[],
  rooms: Room[],
  payments: Payment[],
): RoomLedger {
  const ordered = [...periods]
    .filter((p) => p.status !== 'draft')
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.label.localeCompare(b.label));

  const entries: LedgerEntry[] = [];
  let running = 0;
  for (const period of ordered) {
    const result = computePeriod(period, rooms, payments);
    const statement = result.statements.find((s) => s.roomId === roomId);
    if (!statement) continue;
    running += statement.balanceCents;
    entries.push({
      periodId: period.id,
      label: period.label,
      dueCents: statement.totalDueCents,
      paidCents: statement.paidCents,
      balanceCents: statement.balanceCents,
      runningBalanceCents: running,
    });
  }
  return { roomId, entries, balanceCents: running };
}

function stableNumber(text: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 2_246_822_507);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 3_266_489_909);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export function daysBetween(startISO: string, endISO: string): number {
  const start = Date.parse(`${startISO}T00:00:00Z`);
  const end = Date.parse(`${endISO}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.round((end - start) / 86_400_000) + 1;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
