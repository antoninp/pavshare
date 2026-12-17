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
  keptCents: number;
  balanceCents: number;
  settled: boolean;
  shortCents: number;
  occupancy: Occupancy;
}

export const NEAR_ENOUGH_CENTS = 100;

export function paidEnough(
  balanceCents: number,
  paidCents: number,
  nearEnoughCents = NEAR_ENOUGH_CENTS,
): { settled: boolean; shortCents: number } {
  if (balanceCents <= 0) return { settled: true, shortCents: 0 };
  if (paidCents > 0 && balanceCents <= nearEnoughCents) {
    return { settled: true, shortCents: balanceCents };
  }
  return { settled: false, shortCents: 0 };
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
  const eligible = rooms
    .map((room) => ({ room, occ: occupancyFor(period, room) }))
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
  collectorRoomId?: string,
  nearEnoughCents = NEAR_ENOUGH_CENTS,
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
      const keptCents = room.id === collectorRoomId ? Math.max(0, totalDueCents - paidCents) : 0;
      const balanceCents = totalDueCents - paidCents - keptCents;
      return {
        roomId: room.id,
        roomName: room.name,
        houseId: room.houseId,
        lines,
        totalDueCents,
        directDueCents,
        paidCents,
        keptCents,
        balanceCents,
        ...paidEnough(balanceCents, paidCents, nearEnoughCents),
        occupancy: occupancyFor(period, room),
      };
    });

  const billedCents = sum(period.charges.map((c) => c.amountCents));
  const collectibleCents = sum(statements.map((s) => s.totalDueCents));
  const collectedCents = sum(statements.map((s) => s.paidCents + s.keptCents));

  return {
    periodId: period.id,
    label: period.label,
    daysInPeriod: period.daysInPeriod,
    charges,
    statements,
    billedCents,
    collectibleCents,
    collectedCents,
    outstandingCents: sum(statements.filter((s) => !s.settled).map((s) => s.balanceCents)),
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
  keptCents: number;
  balanceCents: number;
  settled: boolean;
  shortCents: number;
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
  collectorRoomOf: (period: BillPeriod) => string | undefined = () => undefined,
  nearEnoughCents = NEAR_ENOUGH_CENTS,
): RoomLedger {
  const ordered = [...periods]
    .filter((p) => p.status !== 'draft')
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.label.localeCompare(b.label));

  const entries: LedgerEntry[] = [];
  let running = 0;
  for (const period of ordered) {
    const result = computePeriod(period, rooms, payments, collectorRoomOf(period), nearEnoughCents);
    const statement = result.statements.find((s) => s.roomId === roomId);
    if (!statement) continue;
    running += statement.balanceCents;
    entries.push({
      periodId: period.id,
      label: period.label,
      dueCents: statement.totalDueCents,
      paidCents: statement.paidCents,
      keptCents: statement.keptCents,
      balanceCents: statement.balanceCents,
      settled: statement.settled,
      shortCents: statement.shortCents,
      runningBalanceCents: running,
    });
  }
  return { roomId, entries, balanceCents: running };
}

export function paidOnGap(
  paidOnCents: number,
  collectibleCents: number,
  collectedCents: number,
  outstandingCents: number,
): { overCents: number; toComeInCents: number } {
  return {
    overCents: Math.max(0, paidOnCents - collectibleCents),
    toComeInCents: Math.max(
      0,
      Math.min(Math.min(paidOnCents, collectibleCents) - collectedCents, outstandingCents),
    ),
  };
}

export type AcrossBills = { kind: 'credit' | 'short' | 'net'; cents: number };

export function acrossBills(ledgerBalanceCents: number, owedCents: number): AcrossBills | null {
  if (ledgerBalanceCents === owedCents) return null;
  if (ledgerBalanceCents < 0) return { kind: 'credit', cents: -ledgerBalanceCents };
  if (ledgerBalanceCents > owedCents) return { kind: 'short', cents: ledgerBalanceCents - owedCents };
  return { kind: 'net', cents: ledgerBalanceCents };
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
