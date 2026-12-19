import { describe, expect, it } from 'vitest';
import {
  billWordOf,
  lineNameOf,
  lineRenames,
  renamedWord,
  withBillWord,
  withLineName,
  withNames,
} from '../billNames';
import { categoryOf } from '../stats';
import type { BillNames } from '../types';

const household: BillNames[] = [
  { reader: 'mercury', bill: 'Power', lines: [{ from: 'eero device', to: 'Router' }] },
];

describe('billWordOf and lineNameOf', () => {
  it("use the household's words where it has them", () => {
    expect(billWordOf(household, 'mercury', 'Mercury')).toBe('Power');
    expect(lineNameOf(household, 'mercury', 'eero device')).toBe('Router');
    expect(lineNameOf(household, 'mercury', 'EERO DEVICE ')).toBe('Router');
  });

  it("keep the bill's own words everywhere else", () => {
    expect(lineNameOf(household, 'mercury', 'Electricity')).toBe('Electricity');
    expect(billWordOf(household, 'watercare', 'Water')).toBe('Water');
    expect(lineNameOf(undefined, 'mercury', 'eero device')).toBe('eero device');
  });
});

describe('withLineName and withBillWord', () => {
  it('remember a line, and change it the next time', () => {
    const once = withLineName(undefined, 'mercury', 'eero device', 'Router');
    expect(lineNameOf(once, 'mercury', 'eero device')).toBe('Router');
    const twice = withLineName(once, 'mercury', 'eero device', 'Wi-fi');
    expect(twice).toEqual([{ reader: 'mercury', lines: [{ from: 'eero device', to: 'Wi-fi' }] }]);
  });

  it("forget a name set back to the bill's own word", () => {
    expect(withLineName(household, 'mercury', 'eero device', 'eero device')).toEqual([
      { reader: 'mercury', bill: 'Power' },
    ]);
    expect(withBillWord(household, 'mercury', 'mercury', 'Mercury')).toEqual([
      { reader: 'mercury', lines: [{ from: 'eero device', to: 'Router' }] },
    ]);
  });

  it('keep each kind of bill apart, and drop one with nothing left', () => {
    const both = withBillWord(household, 'watercare', 'Water rates', 'Water');
    expect(both.map((n) => n.reader)).toEqual(['mercury', 'watercare']);
    expect(withNames(both, { reader: 'mercury', bill: ' ', lines: [{ from: 'x', to: '' }] })).toEqual([
      { reader: 'watercare', bill: 'Water rates' },
    ]);
  });
});

describe('renamedWord', () => {
  it('finds the new word when only the word was changed', () => {
    expect(renamedWord('Mercury December 2026', 'Power December 2026', 'Mercury')).toBe('Power');
    expect(renamedWord('Mercury December 2026', 'House A power December 2026', 'Mercury')).toBe('House A power');
  });

  it('finds nothing when the month was changed or the word kept', () => {
    expect(renamedWord('Mercury December 2026', 'Power January 2027', 'Mercury')).toBeUndefined();
    expect(renamedWord('Mercury December 2026', 'mercury December 2026', 'Mercury')).toBeUndefined();
    expect(renamedWord('Mercury December 2026', 'December 2026', 'Mercury')).toBeUndefined();
  });
});

describe('categoryOf with renames', () => {
  it('puts an old line under its new name, so its history stays in one place', () => {
    const renames = lineRenames(household);
    expect(categoryOf('eero device', renames)).toBe('Router');
    expect(categoryOf('eero device instalment', renames)).toBe('Router');
    expect(categoryOf('Router', renames)).toBe('Router');
    expect(categoryOf('Electricity', renames)).toBe('Electricity');
  });
});
