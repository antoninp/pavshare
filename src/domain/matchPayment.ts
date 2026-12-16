/** Which of a housemate's bills a payment is for, worked out from the amount. */

import type { RoomStatement } from './calc';
import { awaitsReceipt } from './collector';
import { localDateOf } from './dates';
import type { BillPeriod, Payment } from './types';

export interface MatchBill {
  periodId: string;
  label: string;
  owedCents: number;
  publishedOn?: string;
}

export type Match =
  | { kind: 'fits' }
  | { kind: 'other'; periodId: string }
  | { kind: 'several'; periodIds: string[] }
  | { kind: 'which'; periodIds: string[] }
  | { kind: 'none' };

export function fitsWithin(targetCents: number): number {
  return Math.max(200, Math.round(targetCents * 0.02));
}

const CLEARLY_CLOSER_CENTS = 100;
const MOST_BILLS = 8;
const MOST_TOGETHER = 4;

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

interface Candidate {
  bills: MatchBill[];
  distance: number;
}

export function matchPayment(input: {
  amountCents: number;
  pickedId: string;
  bills: MatchBill[];
  reference?: string;
  paidOn?: string;
}): Match {
  const { amountCents, pickedId, bills, reference, paidOn } = input;
  if (!(amountCents > 0)) return { kind: 'none' };

  const usable = [...bills]
    .sort(oldestFirst)
    .slice(0, MOST_BILLS)
    .filter((bill) => !paidOn || !bill.publishedOn || bill.publishedOn <= paidOn);

  const candidates: Candidate[] = [];
  for (const group of combinations(usable, MOST_TOGETHER)) {
    const target = group.reduce((total, bill) => total + bill.owedCents, 0);
    const distance = Math.abs(amountCents - target);
    if (target > 0 && distance <= fitsWithin(target)) candidates.push({ bills: group, distance });
  }
  if (candidates.length === 0) return { kind: 'none' };

  candidates.sort((a, b) => a.distance - b.distance || a.bills.length - b.bills.length);
  const best = candidates[0]!;
  const close = candidates.filter((c) => c.distance - best.distance <= CLEARLY_CLOSER_CENTS);

  if (close.some((c) => c.bills.length === 1 && c.bills[0]!.periodId === pickedId)) return { kind: 'fits' };
  if (close.length === 1) return matchOf(best, pickedId);

  const scored = close.map((candidate) => ({ candidate, score: referenceScore(candidate.bills, reference) }));
  const top = Math.max(...scored.map((s) => s.score));
  const leaders = scored.filter((s) => s.score === top);
  if (top > 0 && leaders.length === 1) return matchOf(leaders[0]!.candidate, pickedId);

  const singles = leaders.filter((s) => s.candidate.bills.length === 1).map((s) => s.candidate.bills[0]!);
  if (singles.length === 0) return matchOf(leaders[0]!.candidate, pickedId);
  if (singles.length === 1) return matchOf({ bills: singles, distance: 0 }, pickedId);
  return { kind: 'which', periodIds: [...singles].sort(oldestFirst).map((bill) => bill.periodId) };
}

export type Part = { periodId: string; amountCents: number };

export function splitAcross(amountCents: number, bills: MatchBill[], pickedId: string): Part[] {
  const ordered = [...bills].sort(oldestFirst);
  const parts = ordered.map((bill) => ({ periodId: bill.periodId, amountCents: bill.owedCents }));
  const difference = amountCents - parts.reduce((total, part) => total + part.amountCents, 0);
  const takes = parts.find((part) => part.periodId === pickedId) ?? parts[parts.length - 1];
  if (takes) takes.amountCents += difference;
  return parts;
}

export function partsFor(
  match: Match,
  choice: string | null,
  amountCents: number,
  bills: MatchBill[],
  pickedId: string,
): Part[] | null {
  const alone = (periodId: string) => [{ periodId, amountCents }];
  switch (match.kind) {
    case 'other':
      return choice === 'picked' ? alone(pickedId) : alone(match.periodId);
    case 'several':
      return choice === 'picked'
        ? alone(pickedId)
        : splitAcross(amountCents, bills.filter((bill) => match.periodIds.includes(bill.periodId)), pickedId);
    case 'which':
      return choice && match.periodIds.includes(choice) ? alone(choice) : null;
    default:
      return alone(pickedId);
  }
}

export function differenceFrom(
  amountCents: number,
  targetCents: number,
): { kind: 'over' | 'short' | 'exact'; cents: number } {
  if (amountCents > targetCents) return { kind: 'over', cents: amountCents - targetCents };
  if (amountCents < targetCents) return { kind: 'short', cents: targetCents - amountCents };
  return { kind: 'exact', cents: 0 };
}

function matchOf(candidate: Candidate, pickedId: string): Match {
  if (candidate.bills.length > 1) return { kind: 'several', periodIds: candidate.bills.map((b) => b.periodId) };
  const [bill] = candidate.bills;
  return bill!.periodId === pickedId ? { kind: 'fits' } : { kind: 'other', periodId: bill!.periodId };
}

function referenceScore(bills: MatchBill[], reference: string | undefined): number {
  const text = reference?.toLowerCase().trim();
  if (!text) return 0;
  let score = 0;
  for (const bill of bills) {
    for (const word of bill.label.toLowerCase().split(/[^a-z]+/)) {
      if (word.length < 3) continue;
      if (MONTHS.includes(word) ? text.includes(word.slice(0, 3)) : text.includes(word)) score++;
    }
  }
  return score;
}

function oldestFirst(a: MatchBill, b: MatchBill): number {
  return (a.publishedOn ?? '').localeCompare(b.publishedOn ?? '');
}

function combinations<T>(items: T[], most: number): T[][] {
  const out: T[][] = [];
  const walk = (start: number, group: T[]) => {
    if (group.length > 0) out.push(group);
    if (group.length === most) return;
    for (let index = start; index < items.length; index++) walk(index + 1, [...group, items[index]!]);
  };
  walk(0, []);
  return out;
}

export function billsToMatch(
  picked: BillPeriod,
  bills: Array<{ period: BillPeriod; statement: RoomStatement }>,
): MatchBill[] {
  return bills
    .filter(
      ({ period, statement }) =>
        period.status !== 'draft' &&
        (period.collectorUid ?? '') === (picked.collectorUid ?? '') &&
        (period.id === picked.id || !statement.settled),
    )
    .map(({ period, statement }) => ({
      periodId: period.id,
      label: period.label,
      owedCents: Math.max(0, statement.balanceCents),
      publishedOn: period.publishedAt ? localDateOf(period.publishedAt) : undefined,
    }));
}

export function paymentsForParts(
  parts: Part[],
  base: Omit<Payment, 'id' | 'periodId' | 'amountCents' | 'transferId' | 'transferCents'>,
  newId: () => string,
): Payment[] {
  if (parts.length === 1) return [{ ...base, id: newId(), periodId: parts[0]!.periodId, amountCents: parts[0]!.amountCents }];
  const transferId = newId();
  const transferCents = parts.reduce((total, part) => total + part.amountCents, 0);
  return parts.map((part) => ({ ...base, id: newId(), periodId: part.periodId, amountCents: part.amountCents, transferId, transferCents }));
}

export function landlordBillsToMatch(
  picked: BillPeriod,
  periods: BillPeriod[],
  collectibleOf: (period: BillPeriod) => number,
): MatchBill[] {
  return periods
    .filter(
      (period) =>
        period.id === picked.id ||
        ((period.collectorUid ?? '') === (picked.collectorUid ?? '') && awaitsReceipt(period, collectibleOf(period))),
    )
    .map((period) => ({
      periodId: period.id,
      label: period.label,
      owedCents: collectibleOf(period),
      publishedOn: period.publishedAt ? localDateOf(period.publishedAt) : undefined,
    }));
}
