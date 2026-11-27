import { describe, expect, it } from 'vitest';
import { transferOf } from '../transfers';
import type { Payment } from '../types';

function pay(over: Partial<Payment>): Payment {
  return {
    id: 'a',
    periodId: 'merc-oct',
    roomId: 'hugo',
    amountCents: 16_325,
    paidOn: '2026-10-25',
    status: 'claimed',
    recordedBy: 'hugo',
    recordedAt: '2026-10-25T09:00:00Z',
    ...over,
  };
}

describe('transferOf', () => {
  const power = pay({ id: 'a', transferId: 't1', transferCents: 20_600 });
  const water = pay({ id: 'b', periodId: 'water-oct', amountCents: 4_275, transferId: 't1', transferCents: 20_600 });
  const elsewhere = pay({ id: 'c', periodId: 'merc-sep', transferId: 't2', transferCents: 9_000 });

  it('finds the other payments the transfer was split into, and what it came to in all', () => {
    expect(transferOf(power, [power, water, elsewhere])).toEqual({ others: [water], totalCents: 20_600 });
    expect(transferOf(water, [power, water, elsewhere])).toEqual({ others: [power], totalCents: 20_600 });
  });

  it('says nothing about a payment that was a transfer of its own', () => {
    expect(transferOf(pay({ id: 'plain' }), [power, water])).toBeNull();
  });

  it('leaves out a part that never arrived, and says nothing once no part is left', () => {
    const bounced = { ...water, status: 'rejected' as const };
    expect(transferOf(power, [power, bounced])).toBeNull();
    const third = pay({ id: 'd', periodId: 'router-oct', amountCents: 500, transferId: 't1', transferCents: 20_600 });
    expect(transferOf(power, [power, bounced, third])).toEqual({ others: [third], totalCents: 20_600 });
  });

  it('says nothing once the other part has been deleted', () => {
    expect(transferOf(power, [power, elsewhere])).toBeNull();
  });

  it('lists every other bill of a transfer split three ways, and adds them up without a total kept', () => {
    const a = pay({ id: 'a', transferId: 't3', paidOn: '2026-10-25' });
    const b = pay({ id: 'b', periodId: 'water-oct', amountCents: 4_275, transferId: 't3' });
    const c = pay({ id: 'c', periodId: 'router-oct', amountCents: 500, transferId: 't3' });
    expect(transferOf(a, [c, a, b])).toEqual({ others: [b, c], totalCents: 21_100 });
  });
});
