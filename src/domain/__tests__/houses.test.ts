import { describe, expect, it } from 'vitest';
import { houseName, houseNames, whichHouses } from '../houses';
import type { House } from '../types';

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
