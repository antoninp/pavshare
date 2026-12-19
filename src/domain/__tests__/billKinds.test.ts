import { describe, expect, it } from 'vitest';
import {
  billLooks,
  freshColor,
  iconOf,
  inkOn,
  kindHex,
  KIND_COLORS,
  lookOf,
  nameOf,
  suggestKinds,
} from '../billKinds';
import type { BillKind, BillPeriod, Charge } from '../types';

function charge(label: string, amountCents: number, houseIds = ['A'], source = 'Power Ltd'): Charge {
  return {
    id: `charge-${label}-${amountCents}`,
    label,
    source,
    amountCents,
    houseIds,
    basis: 'perPerson',
    collect: true,
  };
}

function bill(id: string, label: string, endDate: string, charges: Charge[], extra: Partial<BillPeriod> = {}): BillPeriod {
  return {
    id,
    label,
    startDate: `${endDate.slice(0, 8)}01`,
    endDate,
    daysInPeriod: 30,
    status: 'published',
    charges,
    occupancy: {},
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...extra,
  };
}

const power = (id: string, month: string, extra: Partial<BillPeriod> = {}) =>
  bill(
    id,
    `Power ${month} 2026`,
    `2026-${String(new Date(`${month} 1, 2026`).getMonth() + 1).padStart(2, '0')}-28`,
    [charge('Electricity', 90_000), charge('Broadband', 11_100, ['A', 'B'])],
    extra,
  );
const powerB = (id: string, month: string, extra: Partial<BillPeriod> = {}) =>
  bill(
    id,
    `Power ${month} 2026`,
    `2026-${String(new Date(`${month} 1, 2026`).getMonth() + 1).padStart(2, '0')}-28`,
    [charge('Electricity', 9_800, ['B'])],
    extra,
  );
const water = (id: string, month: string) =>
  bill(
    id,
    `Water ${month} 2026`,
    `2026-${String(new Date(`${month} 1, 2026`).getMonth() + 1).padStart(2, '0')}-17`,
    [charge('Water', 21_240, ['A', 'B'], 'Example Property Services')],
  );

const POWER: BillKind = { id: 'kind-power', name: 'Power', color: 'yellow', icon: 'power' };
const WATER: BillKind = { id: 'kind-water', name: 'Water', color: 'blue', icon: 'water' };
const POWER_B: BillKind = { id: 'kind-b', name: 'B power', color: 'pink', icon: 'power' };

describe('iconOf', () => {
  it('reads what a charge is for from its name', () => {
    expect(iconOf('Electricity')).toBe('power');
    expect(iconOf('Water')).toBe('water');
    expect(iconOf('Broadband')).toBe('internet');
    expect(iconOf('Router')).toBe('internet');
    expect(iconOf('eero device')).toBe('internet');
    expect(iconOf('Gas')).toBe('gas');
    expect(iconOf('Council rates')).toBe('home');
    expect(iconOf('Rubbish bins')).toBe('rubbish');
    expect(iconOf('Late payment fee')).toBe('other');
  });
});

describe('nameOf', () => {
  it('is the bill name ahead of its month', () => {
    expect(nameOf(power('a', 'October'))).toBe('Power');
    expect(nameOf(water('w', 'August'))).toBe('Water');
  });

  it('falls back on the supplier of the biggest charge for a bill named by its month', () => {
    expect(nameOf(bill('m', 'July 2026', '2026-07-07', [charge('Electricity', 93_714)]))).toBe('Power');
  });
});

describe('lookOf', () => {
  it('looks like what the bill is mostly for', () => {
    expect(lookOf(power('a', 'October'))).toEqual({ kind: null, color: 'yellow', icon: 'power' });
    expect(lookOf(water('w', 'August'))).toEqual({ kind: null, color: 'blue', icon: 'water' });
  });

  it('is plain grey with nothing on it yet', () => {
    expect(lookOf(bill('e', 'New bill', '2026-10-01', []))).toEqual({ kind: null, color: 'grey', icon: 'other' });
  });
});

describe('billLooks', () => {
  it('looks like what each bill is for when the household has no kinds', () => {
    const looks = billLooks([power('a', 'October'), water('w', 'August')]);
    expect(looks.get('a')).toEqual({ kind: null, color: 'yellow', icon: 'power' });
    expect(looks.get('w')).toEqual({ kind: null, color: 'blue', icon: 'water' });
  });

  it('gives a bill the kind named like it', () => {
    const looks = billLooks([power('a', 'October'), water('w', 'August')], [POWER, WATER]);
    expect(looks.get('a')?.kind).toBe(POWER);
    expect(looks.get('w')?.kind).toBe(WATER);
  });

  it('matches names whatever their case, and a kind that begins a longer name', () => {
    const shouting = bill('s', 'POWER B October 2026', '2026-10-28', [charge('Electricity', 1)]);
    const looks = billLooks([shouting], [{ ...POWER, name: 'power' }]);
    expect(looks.get('s')?.kind?.id).toBe('kind-power');
  });

  it('does not take a kind whose name only begins a word of the bill', () => {
    const odd = bill('x', 'Example Water October 2026', '2026-10-28', [charge('Water', 1)]);
    expect(billLooks([odd], [WATER]).get('x')?.kind).toBeNull();
  });

  it('keeps the kind someone picked on a bill', () => {
    const picked = power('a', 'October', { kindId: WATER.id });
    expect(billLooks([picked], [POWER, WATER]).get('a')).toEqual({ kind: WATER, color: 'blue', icon: 'water' });
  });

  it('spreads a pick to the bills with the same name and houses, before and after', () => {
    const periods = [
      power('m-aug', 'August'),
      powerB('a-aug', 'August'),
      powerB('a-sep', 'September', { kindId: POWER_B.id }),
      powerB('a-oct', 'October'),
      power('m-oct', 'October'),
    ];
    const looks = billLooks(periods, [POWER, POWER_B]);
    expect(looks.get('a-aug')?.kind).toBe(POWER_B);
    expect(looks.get('a-oct')?.kind).toBe(POWER_B);
    expect(looks.get('m-aug')?.kind).toBe(POWER);
    expect(looks.get('m-oct')?.kind).toBe(POWER);
  });

  it('follows the newest pick when the house changed its mind', () => {
    const periods = [
      powerB('a-aug', 'August', { kindId: POWER.id }),
      powerB('a-sep', 'September', { kindId: POWER_B.id }),
      powerB('a-oct', 'October'),
    ];
    const looks = billLooks(periods, [POWER, POWER_B]);
    expect(looks.get('a-aug')?.kind).toBe(POWER);
    expect(looks.get('a-oct')?.kind).toBe(POWER_B);
  });

  it('forgets a pick of a kind that has since been deleted', () => {
    const picked = power('a', 'October', { kindId: 'kind-gone' });
    expect(billLooks([picked], [POWER]).get('a')?.kind).toBe(POWER);
    expect(billLooks([picked], []).get('a')).toEqual({ kind: null, color: 'yellow', icon: 'power' });
  });
});

describe('freshColor', () => {
  it('starts on the colour of what it is for', () => {
    expect(freshColor('power', [])).toBe('yellow');
    expect(freshColor('water', ['yellow'])).toBe('blue');
  });

  it('never repeats a colour another kind wears while one is free', () => {
    expect(freshColor('power', ['yellow', 'blue'])).toBe('green');
  });

  it('falls back on grey when every colour is taken', () => {
    const all = KIND_COLORS.filter((c) => c.id !== 'grey').map((c) => c.id);
    expect(freshColor('power', all)).toBe('grey');
  });
});

describe('suggestKinds', () => {
  it('suggests one kind per bill name, most bills first, in colours that differ', () => {
    const periods = [
      power('m-aug', 'August'),
      power('m-sep', 'September'),
      powerB('a-sep', 'September'),
      water('w-aug', 'August'),
    ];
    expect(suggestKinds(periods)).toEqual([
      { name: 'Power', icon: 'power', color: 'yellow', bills: 3 },
      { name: 'Water', icon: 'water', color: 'blue', bills: 1 },
    ]);
  });

  it('leaves out bills a kind already covers, and colours already taken', () => {
    const periods = [power('m-aug', 'August'), water('w-aug', 'August')];
    const taken: BillKind = { ...POWER, color: 'blue' };
    expect(suggestKinds(periods, [taken])).toEqual([{ name: 'Water', icon: 'water', color: 'yellow', bills: 1 }]);
  });

  it('suggests nothing for an empty bill', () => {
    expect(suggestKinds([bill('e', 'New bill', '2026-10-01', [])])).toEqual([]);
  });
});

describe('inkOn', () => {
  it('puts navy on the light colours and white on the dark ones', () => {
    expect(inkOn(kindHex('yellow'))).toBe('dark');
    expect(inkOn(kindHex('green'))).toBe('dark');
    expect(inkOn(kindHex('pink'))).toBe('dark');
    expect(inkOn(kindHex('blue'))).toBe('light');
    expect(inkOn(kindHex('violet'))).toBe('light');
    expect(inkOn(kindHex('forest'))).toBe('light');
  });
});
