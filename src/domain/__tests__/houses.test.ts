import { describe, expect, it } from 'vitest';
import { cannotRemoveHouse, houseName, houseNameProblem, houseNames, usesOfHouse, whichHouses, withHouse } from '../houses';
import type { BillPeriod, House } from '../types';

const two: House[] = [
  { id: 'h-main', name: 'A' },
  { id: 'h-flat', name: 'B' },
];
const three: House[] = [...two, { id: 'h-back', name: 'Back cottage' }];

describe('houseName', () => {
  it("is the house's own name, or its id when it has none", () => {
    expect(houseName(two, 'h-flat')).toBe('B');
    expect(houseName([{ id: 'h-x', name: '' }], 'h-x')).toBe('h-x');
    expect(houseName(two, 'gone')).toBe('gone');
  });
});

describe('houseNames', () => {
  it("names the houses in the household's order, however they were listed", () => {
    expect(houseNames(two, ['h-flat', 'h-main'])).toBe('A & B');
    expect(houseNames(three, ['h-back', 'h-main', 'h-flat'])).toBe('A, B & Back cottage');
    expect(houseNames(two, ['h-flat'])).toBe('B');
    expect(houseNames(two, [])).toBe('');
  });
});

describe('whichHouses', () => {
  it('says "only" for one house, and names several', () => {
    expect(whichHouses(two, ['h-main'])).toBe('A only');
    expect(whichHouses(two, ['h-flat'])).toBe('B only');
    expect(whichHouses(two, ['h-main', 'h-flat'])).toBe('A & B');
    expect(whichHouses(three, ['h-main', 'h-back'])).toBe('A & Back cottage');
  });

  it('says nothing in a household of one house, or for no house', () => {
    expect(whichHouses([{ id: 'h', name: 'Home' }], ['h'])).toBeNull();
    expect(whichHouses(two, [])).toBeNull();
  });
});

describe('editing houses', () => {
  const room = (id: string, houseId: string) => ({ id, name: id, houseId, persons: 1, active: true });
  const bill = (id: string, houseIds: string[]) =>
    ({ id, charges: [{ id: `${id}-c`, houseIds }] }) as unknown as BillPeriod;
  const data = {
    houses: three,
    rooms: [room('r1', 'h-main'), room('r2', 'h-main')],
    periods: [bill('p1', ['h-main', 'h-flat'])],
  };

  it('counts what belongs to a house', () => {
    expect(usesOfHouse(data, 'h-main')).toEqual({ rooms: 2, bills: 1 });
    expect(usesOfHouse(data, 'h-flat')).toEqual({ rooms: 0, bills: 1 });
    expect(usesOfHouse(data, 'h-back')).toEqual({ rooms: 0, bills: 0 });
  });

  it('removes only a house with no rooms and no bills, and never the last one', () => {
    expect(cannotRemoveHouse(data, 'h-main')).toBe('To remove it, move its 2 rooms to another house first.');
    expect(cannotRemoveHouse(data, 'h-flat')).toBe("It can't be removed while it is on a bill: old bills never change.");
    expect(cannotRemoveHouse(data, 'h-back')).toBeNull();
    expect(cannotRemoveHouse({ houses: [two[0]!], rooms: [], periods: [] }, 'h-main')).toBe(
      'The household needs at least one house.',
    );
  });

  it('wants a name no other house has, whatever its case', () => {
    expect(houseNameProblem(two, '  ', 'new')).toBe('Give it a name.');
    expect(houseNameProblem(two, 'b', 'new')).toBe('There is a house B already.');
    expect(houseNameProblem(two, 'B', 'h-flat')).toBeNull();
    expect(houseNameProblem(two, '31', 'new')).toBeNull();
  });

  it('renames in place and adds at the end, trimmed', () => {
    expect(withHouse(two, { id: 'h-main', name: ' A front ' })).toEqual([
      { id: 'h-main', name: 'A front' },
      { id: 'h-flat', name: 'B' },
    ]);
    expect(withHouse(two, { id: 'h-new', name: 'Flat' }).map((h) => h.name)).toEqual(['A', 'B', 'Flat']);
  });
});
