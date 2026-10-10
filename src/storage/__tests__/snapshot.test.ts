import { describe, expect, it } from 'vitest';
import { buildSeedData } from '../../domain/seed';
import { parseSnapshot } from '../snapshot';

describe('parseSnapshot', () => {
  it('reads the file Settings → Download a copy saves', () => {
    const household = buildSeedData();
    const copy = parseSnapshot(JSON.stringify(household, null, 2));
    expect(copy.rooms).toEqual(household.rooms);
    expect(copy.periods).toEqual(household.periods);
    expect(copy.settings).toEqual(household.settings);
  });

  it('takes a copy from before bill files existed', () => {
    const { attachments: _none, ...older } = buildSeedData();
    expect(parseSnapshot(JSON.stringify(older)).attachments).toEqual([]);
  });

  it('turns away a file that is not JSON', () => {
    expect(() => parseSnapshot('%PDF-1.7')).toThrow(/not a copy from the app/);
  });

  it('says what is missing from a file of the wrong shape', () => {
    expect(() => parseSnapshot(JSON.stringify({ rooms: [], settings: {} }))).toThrow(
      /missing houses, periods, payments, users/,
    );
    expect(() => parseSnapshot('[]')).toThrow(/missing/);
  });
});
