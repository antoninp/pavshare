/** Payments that went on the wrong bills, found after the fact, and what puts them right. */

import { fitsWithin, splitAcross, type Part } from './matchPayment';
import type { RoomStatement } from './calc';
import { localDateOf } from './dates';
import type { BillPeriod, Payment } from './types';

export interface MixupBill {
  periodId: string;
  label: string;
  dueCents: number;
  collectorKey: string;
  settled: boolean;
  publishedOn?: string;
}

export type Mixup =
  | { kind: 'swap'; periodIds: [string, string]; payments: [Payment, Payment] }
  | { kind: 'split'; periodIds: string[]; payment: Payment; parts: Part[] }
  | { kind: 'move'; periodIds: [string, string]; payment: Payment; toPeriodId: string };

export function findMixups(bills: MixupBill[], payments: Payment[]): Mixup[] {
  const known = new Map(bills.map((bill) => [bill.periodId, bill]));
  const counted = payments.filter((p) => p.status !== 'rejected' && known.has(p.periodId));
  const out: Mixup[] = [];

  for (const key of new Set(bills.map((bill) => bill.collectorKey))) {
    const group = bills.filter((bill) => bill.collectorKey === key);
    const mine = counted.filter((p) => known.get(p.periodId)!.collectorKey === key);
    const paid = new Map(group.map((bill) => [bill.periodId, 0]));
    for (const payment of mine) paid.set(payment.periodId, paid.get(payment.periodId)! + payment.amountCents);
    const fits = (periodId: string, cents: number) => {
      const due = known.get(periodId)!.dueCents;
      return Math.abs(cents - due) <= fitsWithin(due);
    };
    const open = (ids: string[]) => ids.some((id) => !known.get(id)!.settled || !fits(id, paid.get(id)!));

    const swaps: Mixup[] = [];
    for (const [i, first] of mine.entries()) {
      for (const second of mine.slice(i + 1)) {
        const a = first.periodId;
        const b = second.periodId;
        if (a === b) continue;
        const nowA = paid.get(a)! - first.amountCents + second.amountCents;
        const nowB = paid.get(b)! - second.amountCents + first.amountCents;
        if (fits(a, nowA) && fits(b, nowB) && open([a, b]) && !(fits(a, paid.get(a)!) && fits(b, paid.get(b)!))) {
          swaps.push({ kind: 'swap', periodIds: [a, b], payments: [first, second] });
        }
      }
    }
    if (swaps.length > 0) {
      if (swaps.length === 1) out.push(swaps[0]!);
      continue;
    }

    const moves: Mixup[] = [];
    for (const payment of mine) {
      const from = payment.periodId;
      if (fits(from, paid.get(from)!) || !fits(from, paid.get(from)! - payment.amountCents)) continue;
      for (const bill of group) {
        const to = bill.periodId;
        if (to === from || fits(to, paid.get(to)!) || !fits(to, paid.get(to)! + payment.amountCents)) continue;
        moves.push({ kind: 'move', periodIds: [from, to], payment, toPeriodId: to });
      }
    }
    if (moves.length > 0) {
      if (moves.length === 1) out.push(moves[0]!);
      continue;
    }

    const splits: Mixup[] = [];
    for (const payment of mine) {
      const own = known.get(payment.periodId)!;
      const leftOnOwn = own.dueCents - (paid.get(own.periodId)! - payment.amountCents);
      if (leftOnOwn <= 0 || fits(own.periodId, paid.get(own.periodId)!)) continue;
      const empty = group.filter((bill) => bill.periodId !== own.periodId && paid.get(bill.periodId) === 0);
      for (const others of nonEmptySubsets(empty, 3)) {
        const target = leftOnOwn + others.reduce((total, bill) => total + bill.dueCents, 0);
        if (Math.abs(payment.amountCents - target) > fitsWithin(target)) continue;
        const parts = splitAcross(
          payment.amountCents,
          [
            { periodId: own.periodId, label: own.label, owedCents: leftOnOwn, publishedOn: own.publishedOn },
            ...others.map((bill) => ({ periodId: bill.periodId, label: bill.label, owedCents: bill.dueCents, publishedOn: bill.publishedOn })),
          ],
          own.periodId,
        );
        splits.push({ kind: 'split', periodIds: parts.map((part) => part.periodId), payment, parts });
      }
    }
    if (splits.length === 1) out.push(splits[0]!);
  }
  return out;
}

export function applyMixup(mixup: Mixup, newId: () => string): Payment[] {
  if (mixup.kind === 'swap') {
    const [first, second] = mixup.payments;
    return [
      { ...first, periodId: second.periodId },
      { ...second, periodId: first.periodId },
    ];
  }
  if (mixup.kind === 'move') return [{ ...mixup.payment, periodId: mixup.toPeriodId }];

  const { payment, parts } = mixup;
  const transferId = payment.transferId ?? newId();
  const transferCents = payment.transferCents ?? payment.amountCents;
  const own = parts.find((part) => part.periodId === payment.periodId)!;
  const kept: Payment = { ...payment, amountCents: own.amountCents, transferId, transferCents };
  const added = parts
    .filter((part) => part !== own)
    .map((part): Payment => {
      const { reviewedBy: _by, reviewedAt: _at, reviewNote: _note, ...rest } = payment;
      return { ...rest, id: newId(), periodId: part.periodId, amountCents: part.amountCents, transferId, transferCents };
    });
  return [kept, ...added];
}

export interface PreviewRow {
  periodId: string;
  amountCents: number;
  fromPeriodId?: string;
}

export function previewMixup(mixup: Mixup): PreviewRow[] {
  if (mixup.kind === 'split') return mixup.parts.map((part) => ({ periodId: part.periodId, amountCents: part.amountCents }));
  if (mixup.kind === 'move') {
    return [{ periodId: mixup.toPeriodId, amountCents: mixup.payment.amountCents, fromPeriodId: mixup.payment.periodId }];
  }
  const [first, second] = mixup.payments;
  return [
    { periodId: first.periodId, amountCents: second.amountCents, fromPeriodId: second.periodId },
    { periodId: second.periodId, amountCents: first.amountCents, fromPeriodId: first.periodId },
  ];
}

export function canFixMixup(mixup: Mixup, viewer: { uid: string | undefined; runsBills: boolean }): boolean {
  if (viewer.runsBills) return true;
  const involved = mixup.kind === 'swap' ? mixup.payments : [mixup.payment];
  return involved.every((p) => p.recordedBy === viewer.uid && p.status === 'claimed');
}

function nonEmptySubsets<T>(items: T[], most: number): T[][] {
  const out: T[][] = [];
  const walk = (start: number, group: T[]) => {
    if (group.length > 0) out.push(group);
    if (group.length === most) return;
    for (let index = start; index < items.length; index++) walk(index + 1, [...group, items[index]!]);
  };
  walk(0, []);
  return out;
}

export function mixupBillsFor(bills: Array<{ period: BillPeriod; statement: RoomStatement }>): MixupBill[] {
  return bills
    .filter(({ period }) => period.status !== 'draft')
    .map(({ period, statement }) => ({
      periodId: period.id,
      label: period.label,
      dueCents: statement.totalDueCents - statement.keptCents,
      collectorKey: period.collectorUid ?? '',
      settled: statement.settled,
      publishedOn: period.publishedAt ? localDateOf(period.publishedAt) : undefined,
    }));
}
