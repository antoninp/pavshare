/** A bill's rooms as Collect lists them. */

import type { RoomStatement } from './calc';
import { newestFirst } from './everyonesPayments';
import type { Payment } from './types';

export interface CollectRow {
  statement: RoomStatement;
  payments: Payment[];
}

export function collectRows(
  statements: RoomStatement[],
  payments: Payment[],
  periodId: string,
): { owing: CollectRow[]; paid: CollectRow[]; own: RoomStatement | null } {
  const owing: CollectRow[] = [];
  const paid: CollectRow[] = [];
  let own: RoomStatement | null = null;
  for (const statement of statements) {
    if (statement.keptCents > 0) {
      own = statement;
      continue;
    }
    const theirs = payments
      .filter((p) => p.periodId === periodId && p.roomId === statement.roomId)
      .sort(newestFirst);
    if (statement.totalDueCents === 0 && theirs.length === 0) continue;
    (statement.settled ? paid : owing).push({ statement, payments: theirs });
  }
  return { owing, paid, own };
}
