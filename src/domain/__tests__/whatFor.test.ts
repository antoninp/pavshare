import { describe, expect, it } from 'vitest';
import type { ChargeShare } from '../calc';
import type { Charge } from '../types';
import { moneyFor } from '../whatFor';

function charge(id: string, label: string, collect = true): Charge {
  return { id, label, source: 's', amountCents: 0, houseIds: ['A'], basis: 'perPerson', collect };
}

function line(chargeId: string, shareCents: number): ChargeShare {
  return { chargeId, roomId: 'r', weight: 1, persons: 1, days: 30, daysCovered: 30, shareCents };
}

describe('moneyFor', () => {
  it('adds a category up across bills, biggest first', () => {
    const parts = moneyFor([
      {
        charges: [charge('e1', 'Electricity'), charge('b1', 'Broadband')],
        lines: [line('e1', 23_428), line('b1', 2_081)],
      },
      {
        charges: [charge('e2', 'Electricity'), charge('w2', 'Water')],
        lines: [line('e2', 22_201), line('w2', 8_075)],
      },
    ]);
    expect(parts).toEqual([
      { label: 'Electricity', cents: 45_629 },
      { label: 'Water', cents: 8_075 },
      { label: 'Broadband', cents: 2_081 },
    ]);
  });

  it('counts a plan name or an instalment as the same thing', () => {
    const parts = moneyFor([
      {
        charges: [charge('a', 'Broadband'), charge('b', 'Router instalment')],
        lines: [line('a', 1_000), line('b', 100)],
      },
      {
        charges: [charge('c', 'Broadband'), charge('d', 'Router')],
        lines: [line('c', 1_000), line('d', 100)],
      },
    ]);
    expect(parts).toEqual([
      { label: 'Broadband', cents: 2_000 },
      { label: 'Router', cents: 200 },
    ]);
  });

  it('leaves out what is paid straight to the supplier, so the parts add up to what is owed', () => {
    const parts = moneyFor([
      {
        charges: [charge('e', 'Electricity', false), charge('w', 'Water')],
        lines: [line('e', 5_000), line('w', 1_234)],
      },
    ]);
    expect(parts).toEqual([{ label: 'Water', cents: 1_234 }]);
  });

  it('skips shares of nothing and lines whose charge has gone', () => {
    const parts = moneyFor([
      { charges: [charge('w', 'Water')], lines: [line('w', 0), line('gone', 900)] },
    ]);
    expect(parts).toEqual([]);
  });
});
