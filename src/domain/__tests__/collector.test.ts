import { describe, expect, it } from 'vitest';
import { awaitsReceipt, collectorRoomOf, landlordOf, needsCollectorRoom, withCollectorRoom } from '../collector';
import type { BillPeriod, Settings, UserProfile } from '../types';

const ruby: UserProfile = { uid: 'ruby', email: 'ruby@x', displayName: 'Ruby', role: 'manager', roomId: 'room-ruby' };
const wren: UserProfile = { uid: 'wren', email: 'wren@x', displayName: 'Wren', role: 'manager', roomId: 'room-b' };
const admin: UserProfile = { uid: 'admin', email: 'admin@x', role: 'admin' };

function bill(overrides: Partial<BillPeriod> = {}): BillPeriod {
  return {
    id: 'p1',
    label: 'Water August 2026',
    startDate: '2026-07-08',
    endDate: '2026-08-08',
    daysInPeriod: 32,
    status: 'published',
    charges: [],
    occupancy: {},
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

describe('withCollectorRoom', () => {
  it('keeps the room the collector is in when the bill is saved', () => {
    const saved = withCollectorRoom(bill({ collectorUid: 'ruby' }), [ruby, wren]);
    expect(saved.collectorRoom).toEqual({ uid: 'ruby', roomId: 'room-ruby' });
  });

  it('leaves it alone on later saves, after the collector has moved', () => {
    const saved = withCollectorRoom(bill({ collectorUid: 'ruby' }), [ruby]);
    const moved = { ...ruby, roomId: 'room-hugo' };
    expect(withCollectorRoom(saved, [moved]).collectorRoom).toEqual({ uid: 'ruby', roomId: 'room-ruby' });
  });

  it('keeps the new collector’s room when the bill changes hands', () => {
    const saved = withCollectorRoom(bill({ collectorUid: 'ruby' }), [ruby, wren]);
    const handedOver = withCollectorRoom({ ...saved, collectorUid: 'wren' }, [ruby, wren]);
    expect(handedOver.collectorRoom).toEqual({ uid: 'wren', roomId: 'room-b' });
  });

  it('drops it when the bill no longer names a collector', () => {
    const saved = withCollectorRoom(bill({ collectorUid: 'ruby' }), [ruby]);
    expect(withCollectorRoom({ ...saved, collectorUid: undefined }, [ruby])).not.toHaveProperty('collectorRoom');
  });

  it('remembers a collector with no room of their own', () => {
    expect(withCollectorRoom(bill({ collectorUid: 'admin' }), [admin]).collectorRoom).toEqual({ uid: 'admin' });
  });

  it('keeps nothing when the collector cannot be found', () => {
    expect(withCollectorRoom(bill({ collectorUid: 'gone' }), [ruby])).not.toHaveProperty('collectorRoom');
  });
});

describe('collectorRoomOf', () => {
  it('uses the room kept on the bill, even once the login has gone', () => {
    const saved = withCollectorRoom(bill({ collectorUid: 'ruby' }), [ruby]);
    expect(collectorRoomOf(saved, [])).toBe('room-ruby');
  });

  it('looks the room up for a bill from before rooms were kept', () => {
    expect(collectorRoomOf(bill({ collectorUid: 'ruby' }), [ruby])).toBe('room-ruby');
  });

  it('ignores a room kept for someone who no longer collects the bill', () => {
    const stale = bill({ collectorUid: 'wren', collectorRoom: { uid: 'ruby', roomId: 'room-ruby' } });
    expect(collectorRoomOf(stale, [ruby, wren])).toBe('room-b');
  });

  it('has no room for a bill with no collector, or a collector with none', () => {
    expect(collectorRoomOf(bill(), [ruby])).toBeUndefined();
    expect(collectorRoomOf(withCollectorRoom(bill({ collectorUid: 'admin' }), [admin]), [admin])).toBeUndefined();
  });
});

describe('needsCollectorRoom', () => {
  it('picks out the older bills that can have their room kept', () => {
    expect(needsCollectorRoom(bill({ collectorUid: 'ruby' }), [ruby])).toBe(true);
    expect(needsCollectorRoom(withCollectorRoom(bill({ collectorUid: 'ruby' }), [ruby]), [ruby])).toBe(false);
    expect(needsCollectorRoom(bill(), [ruby])).toBe(false);
    expect(needsCollectorRoom(bill({ collectorUid: 'gone' }), [ruby])).toBe(false);
  });
});

describe('awaitsReceipt', () => {
  const paid = { paidTo: 'Example Property', amountCents: 1, paidOn: '2026-09-01', recordedBy: 'ruby', recordedAt: '2026-09-01T00:00:00Z' };

  it('wants the receipt for a published bill that names its collector and is not paid on', () => {
    expect(awaitsReceipt(bill({ collectorUid: 'ruby' }), 40_000)).toBe(true);
  });

  it('wants nothing once it is paid on, or while it is a draft', () => {
    expect(awaitsReceipt(bill({ collectorUid: 'ruby', settlement: paid }), 40_000)).toBe(false);
    expect(awaitsReceipt(bill({ collectorUid: 'ruby', status: 'draft' }), 40_000)).toBe(false);
  });

  it('leaves bills from before bills named a collector alone: they came before receipts were kept', () => {
    expect(awaitsReceipt(bill(), 40_000)).toBe(false);
  });

  it('wants nothing for a bill with nothing to collect, like one paid straight to the supplier', () => {
    expect(awaitsReceipt(bill({ collectorUid: 'wren' }), 0)).toBe(false);
  });
});

describe('landlordOf', () => {
  const settings: Settings = { currencySymbol: '$', locale: 'en-NZ', payTo: '', householdName: 'Example Way' };
  const paidTo = (name: string, recordedAt: string): BillPeriod =>
    bill({ id: recordedAt, settlement: { paidTo: name, amountCents: 1, paidOn: '2026-09-01', recordedBy: 'ruby', recordedAt } });

  it('is the landlord named in Settings', () => {
    expect(landlordOf({ ...settings, landlord: '  Example Property  ' }, [paidTo('Someone else', '2026-09-01')])).toBe(
      'Example Property',
    );
  });

  it('is whoever was paid last, when Settings names nobody', () => {
    const periods = [paidTo('Example Realty', '2026-08-01'), paidTo('Example Property', '2026-09-01')];
    expect(landlordOf(settings, periods)).toBe('Example Property');
  });

  it('is Example Property before anything has been paid on', () => {
    expect(landlordOf({ ...settings, landlord: '  ' }, [bill()])).toBe('Example Property');
  });
});
