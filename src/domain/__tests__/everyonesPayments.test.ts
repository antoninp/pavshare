import { describe, expect, it } from 'vitest';
import { paidEnough, type RoomStatement } from '../calc';
import { everyonesPayments, standingOf } from '../everyonesPayments';
import type { Payment } from '../types';

function statement(roomId: string, due: number, paid = 0, kept = 0): RoomStatement {
  return {
    roomId,
    roomName: roomId[0]!.toUpperCase() + roomId.slice(1),
    houseId: 'A',
    lines: [],
    totalDueCents: due,
    directDueCents: 0,
    paidCents: paid,
    uncheckedCents: 0,
    keptCents: kept,
    balanceCents: due - paid - kept,
    ...paidEnough(due - paid - kept, paid),
    occupancy: { persons: 1, occupiedDays: 30 },
  };
}

function payment(id: string, roomId: string, extra: Partial<Payment> = {}): Payment {
  return {
    id,
    periodId: 'aug',
    roomId,
    amountCents: 1000,
    paidOn: '2026-08-12',
    status: 'claimed',
    recordedBy: roomId,
    recordedAt: '2026-08-12T10:00:00Z',
    ...extra,
  };
}

describe('standingOf', () => {
  it('owes what is left, is paid at nothing left, and collects with a share of its own kept', () => {
    expect(standingOf(statement('tessa', 5000, 2000))).toEqual({ kind: 'owes', cents: 3000 });
    expect(standingOf(statement('tessa', 5000, 5000))).toEqual({ kind: 'paid' });
    expect(standingOf(statement('ruby', 5000, 0, 5000))).toEqual({ kind: 'collects' });
  });

  it('counts a room that paid more than its share as paid', () => {
    expect(standingOf(statement('tessa', 5000, 6000))).toEqual({ kind: 'paid' });
  });

  it('counts a room within a dollar as paid, and says how short', () => {
    expect(standingOf(statement('tessa', 5000, 4981))).toEqual({ kind: 'paid', shortCents: 19 });
    expect(standingOf(statement('tessa', 5000, 3900))).toEqual({ kind: 'owes', cents: 1100 });
  });
});

describe('everyonesPayments', () => {
  const statements = [statement('tessa', 5000, 5000), statement('ruby', 5000, 0, 5000), statement('otis', 5000, 1000)];

  it('puts the viewer first, then the rooms in the order of the split', () => {
    const rooms = everyonesPayments(statements, [], 'aug', 'otis');
    expect(rooms.map((r) => [r.roomId, r.mine])).toEqual([
      ['otis', true],
      ['tessa', false],
      ['ruby', false],
    ]);
  });

  it('keeps the split order for someone with no room', () => {
    expect(everyonesPayments(statements, [], 'aug', null).map((r) => r.roomId)).toEqual(['tessa', 'ruby', 'otis']);
  });

  it("lists each room's payments on this bill, newest first", () => {
    const rooms = everyonesPayments(
      statements,
      [
        payment('old', 'tessa', { paidOn: '2026-08-01' }),
        payment('new', 'tessa', { paidOn: '2026-08-20' }),
        payment('other-bill', 'tessa', { periodId: 'jul' }),
        payment('otis', 'otis'),
      ],
      'aug',
      'otis',
    );
    expect(rooms.find((r) => r.roomId === 'tessa')!.payments.map((p) => p.id)).toEqual(['new', 'old']);
    expect(rooms.find((r) => r.roomId === 'otis')!.payments.map((p) => p.id)).toEqual(['otis']);
  });

  it('orders payments made the same day by when they were recorded', () => {
    const rooms = everyonesPayments(
      statements,
      [
        payment('first', 'tessa', { recordedAt: '2026-08-12T09:00:00Z' }),
        payment('second', 'tessa', { recordedAt: '2026-08-12T18:00:00Z' }),
      ],
      'aug',
      null,
    );
    expect(rooms[0]!.payments.map((p) => p.id)).toEqual(['second', 'first']);
  });

  it("shows a room its own payment that never arrived, and nobody else", () => {
    const missing = payment('missing', 'otis', { status: 'rejected', reviewNote: 'Not in the account' });
    const received = payment('received', 'tessa', { status: 'confirmed' });
    const theirMissing = payment('their-missing', 'tessa', { status: 'rejected' });
    const mine = everyonesPayments(statements, [missing, received, theirMissing], 'aug', 'otis');
    expect(mine.find((r) => r.roomId === 'otis')!.payments.map((p) => p.id)).toEqual(['missing']);
    expect(mine.find((r) => r.roomId === 'tessa')!.payments.map((p) => p.id)).toEqual(['received']);

    const tessa = everyonesPayments(statements, [missing, received, theirMissing], 'aug', 'tessa');
    expect(tessa.find((r) => r.roomId === 'otis')!.payments).toEqual([]);
    expect(tessa.find((r) => r.roomId === 'tessa')!.payments.map((p) => p.id).sort()).toEqual(['received', 'their-missing']);
  });

  it('leaves out a room with nothing to pay and nothing paid, but not one that paid', () => {
    const withNothing = [...statements, statement('gone', 0), statement('overpaid', 0, 500)];
    const rooms = everyonesPayments(withNothing, [payment('p', 'overpaid')], 'aug', null);
    expect(rooms.map((r) => r.roomId)).toEqual(['tessa', 'ruby', 'otis', 'overpaid']);
  });
});
