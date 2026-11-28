import { describe, expect, it } from 'vitest';
import { paidEnough, type RoomStatement } from '../calc';
import { collectOrder, collectRows } from '../collectList';
import type { BillPeriod, Payment } from '../types';

function statement(roomId: string, due: number, paid = 0, kept = 0): RoomStatement {
  return {
    roomId,
    roomName: roomId,
    houseId: 'A',
    lines: [],
    totalDueCents: due,
    directDueCents: 0,
    paidCents: paid,
    keptCents: kept,
    balanceCents: due - paid - kept,
    ...paidEnough(due - paid - kept, paid),
    occupancy: { persons: 1, occupiedDays: 30 },
  };
}

function pay(id: string, roomId: string, over: Partial<Payment> = {}): Payment {
  return {
    id,
    periodId: 'aug',
    roomId,
    amountCents: 1_000,
    paidOn: '2026-08-20',
    status: 'claimed',
    recordedBy: roomId,
    recordedAt: '2026-08-20T09:00:00Z',
    ...over,
  };
}

describe('collectRows', () => {
  it('puts rooms still to pay first and paid ones after, in the order of the split', () => {
    const rows = collectRows(
      [statement('tessa', 5_000, 5_000), statement('hugo', 5_000), statement('marlo', 5_000, 4_981)],
      [pay('a', 'tessa', { amountCents: 5_000 }), pay('k', 'marlo', { amountCents: 4_981 })],
      'aug',
    );
    expect(rows.owing.map((r) => r.statement.roomId)).toEqual(['hugo']);
    expect(rows.paid.map((r) => r.statement.roomId)).toEqual(['tessa', 'marlo']);
    expect(rows.paid[0]!.payments.map((p) => p.id)).toEqual(['a']);
  });

  it("keeps the collector's own share out of the rows, even with a payment on it", () => {
    const rows = collectRows([statement('ruby', 5_000, 1_000, 4_000)], [pay('e', 'ruby')], 'aug');
    expect(rows.owing).toEqual([]);
    expect(rows.paid).toEqual([]);
    expect(rows.own?.roomId).toBe('ruby');
  });

  it('keeps a payment that never arrived with its room, which is still to pay', () => {
    const bounced = pay('s', 'otis', { status: 'rejected' });
    const rows = collectRows([statement('otis', 5_000)], [bounced], 'aug');
    expect(rows.owing[0]!.payments).toEqual([bounced]);
  });

  it('lists a room’s payments newest first, and only this bill’s', () => {
    const rows = collectRows(
      [statement('tessa', 5_000, 3_000)],
      [
        pay('old', 'tessa', { paidOn: '2026-08-01' }),
        pay('new', 'tessa', { paidOn: '2026-08-20' }),
        pay('mid', 'tessa', { paidOn: '2026-08-10' }),
        pay('other', 'tessa', { periodId: 'sep' }),
      ],
      'aug',
    );
    expect(rows.owing[0]!.payments.map((p) => p.id)).toEqual(['new', 'mid', 'old']);
  });

  it('leaves out a room with nothing to pay and nothing paid', () => {
    const rows = collectRows([statement('direct', 0)], [], 'aug');
    expect(rows.owing).toEqual([]);
    expect(rows.paid).toEqual([]);
  });
});

describe('collectOrder', () => {
  const bill = (id: string, status: BillPeriod['status'] = 'published') => ({ id, status }) as BillPeriod;
  const outstanding = (entries: Array<[string, number]>) =>
    new Map(entries.map(([id, outstandingCents]) => [id, { outstandingCents }]));

  it('puts bills still collecting before paid ones, each newest first', () => {
    const order = collectOrder(
      [bill('nov-water'), bill('nov-power'), bill('oct-water'), bill('aug-power')],
      outstanding([
        ['nov-water', 0],
        ['nov-power', 12_000],
        ['oct-water', 0],
        ['aug-power', 3_000],
      ]),
    );
    expect(order.collecting.map((p) => p.id)).toEqual(['nov-power', 'aug-power']);
    expect(order.paid.map((p) => p.id)).toEqual(['nov-water', 'oct-water']);
  });

  it('leaves drafts out', () => {
    const order = collectOrder([bill('dec', 'draft'), bill('nov')], outstanding([['dec', 5_000], ['nov', 0]]));
    expect([...order.collecting, ...order.paid].map((p) => p.id)).toEqual(['nov']);
  });

  it('counts a bill as paid once nothing is outstanding, a room $0.19 short included', () => {
    const order = collectOrder([bill('nov')], outstanding([['nov', 0]]));
    expect(order.paid.map((p) => p.id)).toEqual(['nov']);
  });

  it('keeps a bill it has no figures for with the ones still collecting, where it is seen', () => {
    const order = collectOrder([bill('nov')], new Map());
    expect(order.collecting.map((p) => p.id)).toEqual(['nov']);
  });
});
