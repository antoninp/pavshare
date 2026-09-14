import { describe, expect, it } from 'vitest';
import { computePeriod } from '../calc';
import { billMessage, houseParts, housesLabel, paidOnMessage } from '../shareMessage';
import type { BillPeriod, House, Room } from '../types';

const houses: House[] = [
  { id: 'A', name: 'A' },
  { id: 'B', name: 'B' },
];

const rooms: Room[] = [
  { id: 'a', name: 'Ruby', houseId: 'A', persons: 3, active: true },
  { id: 'b', name: 'Wren', houseId: 'B', persons: 1, active: true },
];

function bill(houseIds: string[], amountCents: number): BillPeriod {
  return {
    id: 'p',
    label: 'Water August 2026',
    startDate: '2026-07-17',
    endDate: '2026-08-17',
    daysInPeriod: 32,
    status: 'published',
    charges: [{ id: 'c', label: 'Water', source: 't', amountCents, houseIds, basis: 'perPerson', collect: true }],
    occupancy: {},
    createdAt: '',
    updatedAt: '',
  };
}

describe('share messages', () => {
  it('names the one house a bill is for', () => {
    const parts = houseParts(computePeriod(bill(['B'], 24_000), rooms, []), houses);
    expect(housesLabel(parts)).toBe('House B');
    expect(
      billMessage({ label: 'B electricity September 2026', parts, totalCents: 24_000, symbol: '$', url: 'https://x' }),
    ).toBe('House B — B electricity September 2026 is in: $240.00. Your share is in the app: https://x');
  });

  it("gives both houses and each house's part when a bill is shared", () => {
    const parts = houseParts(computePeriod(bill(['A', 'B'], 40_000), rooms, []), houses);
    expect(parts).toEqual([
      { name: 'A', cents: 30_000 },
      { name: 'B', cents: 10_000 },
    ]);
    expect(
      billMessage({ label: 'Water August 2026', parts, totalCents: 40_000, due: '2 Sep 2026', symbol: '$', url: 'https://x' }),
    ).toBe(
      'Houses A & B — Water August 2026 is in: $400.00 (house A $300.00 · house B $100.00), due 2 Sep 2026. Your share is in the app: https://x',
    );
  });

  it('says which house a landlord payment was for', () => {
    const parts = houseParts(computePeriod(bill(['A'], 88_802), rooms, []), houses);
    expect(
      paidOnMessage({ label: 'Power August 2026', parts, paidTo: 'Example Property', amountCents: 88_802, symbol: '$', url: 'https://x' }),
    ).toBe('House A — Power August 2026 has been paid to Example Property: $888.02. Details in the app: https://x');
  });
});
