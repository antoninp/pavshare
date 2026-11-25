/** A bill's payments room by room, as a housemate sees them on a bill in full. */

import type { RoomStatement } from './calc';
import type { Payment } from './types';

export type RoomStanding =
  | { kind: 'collects' }
  | { kind: 'paid'; shortCents?: number }
  | { kind: 'owes'; cents: number };

export interface RoomPayments {
  roomId: string;
  roomName: string;
  mine: boolean;
  standing: RoomStanding;
  payments: Payment[];
}

export function standingOf(statement: RoomStatement): RoomStanding {
  if (!statement.settled) return { kind: 'owes', cents: statement.balanceCents };
  if (statement.keptCents > 0) return { kind: 'collects' };
  return statement.shortCents > 0 ? { kind: 'paid', shortCents: statement.shortCents } : { kind: 'paid' };
}

export function newestFirst(a: Payment, b: Payment): number {
  return b.paidOn.localeCompare(a.paidOn) || b.recordedAt.localeCompare(a.recordedAt);
}

export function everyonesPayments(
  statements: RoomStatement[],
  payments: Payment[],
  periodId: string,
  myRoomId: string | null,
): RoomPayments[] {
  const rooms = statements
    .map((statement) => {
      const mine = statement.roomId === myRoomId;
      const theirs = payments
        .filter(
          (payment) =>
            payment.periodId === periodId &&
            payment.roomId === statement.roomId &&
            (mine || payment.status !== 'rejected'),
        )
        .sort(newestFirst);
      return {
        roomId: statement.roomId,
        roomName: statement.roomName,
        mine,
        standing: standingOf(statement),
        payments: theirs,
        due: statement.totalDueCents,
      };
    })
    .filter((room) => room.due > 0 || room.payments.length > 0)
    .map(({ due: _due, ...room }) => room);
  return rooms.sort((a, b) => Number(b.mine) - Number(a.mine));
}
