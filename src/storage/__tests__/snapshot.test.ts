import { describe, expect, it } from 'vitest';
import { buildExampleHousehold } from '../../domain/__tests__/exampleHousehold';
import { parseSnapshot, snapshotJson } from '../snapshot';

describe('parseSnapshot', () => {
  it('reads the file Settings → Download a copy saves', () => {
    const household = buildExampleHousehold();
    const copy = parseSnapshot(JSON.stringify(household, null, 2));
    expect(copy.data.rooms).toEqual(household.rooms);
    expect(copy.data.periods).toEqual(household.periods);
    expect(copy.data.settings).toEqual(household.settings);
    expect(copy.files).toEqual({});
  });

  it('brings the bill files along when the copy has them', () => {
    const household = buildExampleHousehold();
    const copy = parseSnapshot(snapshotJson(household, { 'file-1': 'YWJj' }));
    expect(copy.files).toEqual({ 'file-1': 'YWJj' });
    expect(copy.data).not.toHaveProperty('files');
  });

  it('takes a copy from before bill files existed', () => {
    const { attachments: _none, ...older } = buildExampleHousehold();
    expect(parseSnapshot(JSON.stringify(older)).data.attachments).toEqual([]);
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
