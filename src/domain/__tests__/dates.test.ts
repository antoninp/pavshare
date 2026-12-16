import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localDate, localDateOf, monthBefore } from '../dates';

let zoneBefore: string | undefined;
beforeEach(() => {
  zoneBefore = process.env.TZ;
});
afterEach(() => {
  if (zoneBefore === undefined) delete process.env.TZ;
  else process.env.TZ = zoneBefore;
});

describe('localDate', () => {
  it("is New Zealand's date in the morning, while UTC is still on yesterday", () => {
    process.env.TZ = 'Pacific/Auckland';
    const morning = new Date('2026-12-16T20:00:00Z');
    expect(morning.toISOString().slice(0, 10)).toBe('2026-12-16');
    expect(localDate(morning)).toBe('2026-12-17');
  });

  it("is the evening's date behind UTC, where UTC has already moved on", () => {
    process.env.TZ = 'America/Los_Angeles';
    expect(localDate(new Date('2026-12-17T04:00:00Z'))).toBe('2026-12-16');
  });

  it('keeps local midnight on the 1st as the 1st', () => {
    process.env.TZ = 'Pacific/Auckland';
    expect(localDate(new Date(2026, 10, 1))).toBe('2026-11-01');
  });
});

describe('localDateOf', () => {
  it('gives the day a stored timestamp fell on here', () => {
    process.env.TZ = 'Pacific/Auckland';
    expect(localDateOf('2026-11-30T19:30:00.000Z')).toBe('2026-12-01');
    process.env.TZ = 'UTC';
    expect(localDateOf('2026-11-30T19:30:00.000Z')).toBe('2026-11-30');
  });

  it('passes through something that is not a timestamp', () => {
    expect(localDateOf('not a date')).toBe('not a date');
  });
});

describe('monthBefore', () => {
  it('is the whole of the month just gone', () => {
    expect(monthBefore('2026-12-17')).toEqual({ startDate: '2026-11-01', endDate: '2026-11-30' });
    expect(monthBefore('2026-03-01')).toEqual({ startDate: '2026-02-01', endDate: '2026-02-28' });
    expect(monthBefore('2028-03-31')).toEqual({ startDate: '2028-02-01', endDate: '2028-02-29' });
  });

  it('rolls January back into December of the year before', () => {
    expect(monthBefore('2027-01-05')).toEqual({ startDate: '2026-12-01', endDate: '2026-12-31' });
  });

  it("doesn't move with the zone, where building it from local midnight did", () => {
    process.env.TZ = 'Pacific/Auckland';
    const today = new Date(2026, 11, 17);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    const start = new Date(end.getFullYear(), end.getMonth(), 1);
    expect([start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)]).toEqual(['2026-10-31', '2026-11-29']);

    expect(monthBefore(localDate(today))).toEqual({ startDate: '2026-11-01', endDate: '2026-11-30' });
  });
});
