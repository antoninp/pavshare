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
  prepaidDays: number;
  creditCents: number;
  dueCents: number;
}

export interface ChargeResult {
  charge: Charge;
  shares: ChargeShare[];
  amountCents: number;
  creditedCents: number;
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
  totalCreditCents: number;
  paidCents: number;
  pendingCents: number;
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
  outstandingCents: number;
  warnings: string[];
}

const FULL_OCCUPANCY = (daysInPeriod: number, persons: number): Occupancy => ({
  persons,
  occupiedDays: daysInPeriod,
});

export function occupancyFor(period: BillPeriod, room: Room): Occupancy {
  const stored = period.occupancy[room.id];
  if (!stored) return FULL_OCCUPANCY(period.daysInPeriod, room.persons);
  return {
    persons: Number.isFinite(stored.persons) ? Math.max(0, stored.persons) : room.persons,
    occupiedDays: clamp(stored.occupiedDays ?? period.daysInPeriod, 0, period.daysInPeriod),
  };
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

  const shareCents = allocate(charge.amountCents, eligible.map((e) => e.weight));

  const chargeDays = chargeDaysFor(charge, period);

  const shares: ChargeShare[] = eligible.map((entry, i) => {
    const share = shareCents[i] ?? 0;
    const liableDays =
      period.daysInPeriod > 0
        ? (chargeDays * entry.occ.occupiedDays) / period.daysInPeriod
        : 0;
    const prepaidDays = clamp(charge.prepaidDays?.[entry.room.id] ?? 0, 0, liableDays);
    const creditCents =
      liableDays > 0 && prepaidDays > 0
        ? Math.min(share, Math.round((share * prepaidDays) / liableDays))
        : 0;
    return {
      chargeId: charge.id,
      roomId: entry.room.id,
      weight: entry.weight,
      shareCents: share,
      prepaidDays,
      creditCents,
      dueCents: share - creditCents,
    };
  });

  const creditedCents = shares.reduce((a, s) => a + s.creditCents, 0);

  return {
    charge,
    shares,
    amountCents: charge.amountCents,
    creditedCents,
    collectibleCents: charge.amountCents - creditedCents,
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
      let totalCreditCents = 0;
      for (const line of lines) {
        totalCreditCents += line.creditCents;
        if (collectsById.get(line.chargeId)) totalDueCents += line.dueCents;
        else directDueCents += line.dueCents;
      }
      const mine = periodPayments.filter((p) => p.roomId === room.id);
      const paidCents = sum(mine.filter((p) => p.status === 'confirmed').map((p) => p.amountCents));
      const pendingCents = sum(mine.filter((p) => p.status === 'claimed').map((p) => p.amountCents));
      return {
        roomId: room.id,
        roomName: room.name,
        houseId: room.houseId,
        lines,
        totalDueCents,
        directDueCents,
        totalCreditCents,
        paidCents,
        pendingCents,
        balanceCents: totalDueCents - paidCents,
        occupancy: occupancyFor(period, room),
      };
    });

  const billedCents = sum(period.charges.map((c) => c.amountCents));
  const collectibleCents = sum(statements.map((s) => s.totalDueCents));
  const collectedCents = sum(statements.map((s) => s.paidCents));

  return {
    periodId: period.id,
    label: period.label,
    daysInPeriod: period.daysInPeriod,
    charges,
    statements,
    billedCents,
    collectibleCents,
    collectedCents,
    outstandingCents: collectibleCents - collectedCents,
    warnings: warningsFor(period, charges, rooms),
  };
}

function warningsFor(period: BillPeriod, charges: ChargeResult[], rooms: Room[]): string[] {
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
  const roomIds = new Set(rooms.map((r) => r.id));
  for (const charge of period.charges) {
    for (const id of Object.keys(charge.prepaidDays ?? {})) {
      if (!roomIds.has(id)) {
        warnings.push(`"${charge.label}" has prepaid days for a room that no longer exists.`);
        break;
      }
    }
  }
  return warnings;
}

export interface LedgerEntry {
  periodId: string;
  label: string;
  dueCents: number;
  paidCents: number;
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
      runningBalanceCents: running,
    });
  }
  return { roomId, entries, balanceCents: running };
}

export function daysBetween(startISO: string, endISO: string): number {
  const start = Date.parse(`${startISO}T00:00:00Z`);
  const end = Date.parse(`${endISO}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.round((end - start) / 86_400_000) + 1;
}

export function chargeDaysFor(charge: Charge, period: BillPeriod): number {
  if (charge.daysCovered && charge.daysCovered > 0) return charge.daysCovered;
  if (charge.coversFrom && charge.coversTo) {
    const days = daysBetween(charge.coversFrom, charge.coversTo);
    if (days > 0) return days;
  }
  return period.daysInPeriod;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
